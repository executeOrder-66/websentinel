# WebSentinel — Notification Permission Phase (the request, the site's permission, and Allow-button wording)

**Date:** 2026-10-24
**Status:** Accepted 2026-10-24 by the maintainer ("approved"), as
drafted. The draft was revised the same day at the maintainer's request to
include seeing the page's own request ("include it in the decision").
**Amends:**
- Decision 0007's out-of-scope list, which kept "notification-scam rules"
  (Chapter 10.12) out.

It rests on Lessons 10.12.1 ("Understanding Notification Scams") and
10.12.2 ("Building Contextual Rules"), read in full 2026-10-24.
- Lesson 10.12.2 built the Allow-button rule for the course's codebase and
  measured it in Chromium 141.
- Lesson 10.12.1 §6 measured how a content script can see the page's
  request, and left whether to do it to the maintainer.
- This record does it (§3).

The lessons are authoritative for what they measured. Where this repo
differs, the section says so and why. Nothing here has been measured in
Brave yet.

---

## 1. What it is

The browser's prompt ("localhost wants to: Show notifications. Allow /
Block") is browser interface. No extension can read it, label it or press
it (Lesson 10.12.1 §4). The risk is in pressing Allow. A site with
permission, and whoever runs its push service, can send messages that look
like system alerts, even after its page is closed (Lesson 10.12.1 §2, from
MDN). What WebSentinel can do is tell the person, before they choose,
what it saw:

1. **That the page asked, and when** (§3, §4). The page-scan finding is
   "Asked to show you notifications". It says when the page asked: before
   any click on it, or how soon after a click on what. Low; medium when
   the click was on an Allow button with "to continue" or "verify you're
   human" wording next to it, the "click Allow to continue" pattern
   (Lesson 10.12.1 §4).
2. **Whether the site already has permission** (§5), one line in each
   finding.
3. **An Allow button beside pretext wording, in Inspect Mode** (§6), the
   rule Lesson 10.12.2 built. If the page asked right after that button
   was pressed, it's medium too.

**What it doesn't do:**
- **Block or answer prompts.** The browser's own Block button, and its
  setting to stop all sites asking, already do that (§10).
- **Catch every request** (§3, "What it misses").

---

## 2. What the lessons and the documentation say

**Measured by the lessons** (Chromium 141, headless, through Playwright):
- **Seeing the request** (Lesson 10.12.1 §6): a wrapper on
  `Notification.requestPermission` saw 0 calls from a normal content
  script and 1 from a `"world": "MAIN"` script. The page can see the
  main-world wrapper through `toString()`. `Notification.permission` read
  the same in both worlds.
- **Permission state** (Lesson 10.12.1 §2): `"default"` on `localhost` (a
  secure context). `"denied"` on a plain-`http:` page that isn't local,
  where the request was denied in about 2 ms.
- **Text alone is weak** (Lesson 10.12.1 §5). A plain pattern:
  - matches an order-alert pre-prompt and a quotation in `<pre><code>`;
  - misses pseudo-elements, canvas, split spans, zero-width characters,
    homoglyphs, shadow roots, iframes and late text.
- **The Allow-button rule** (Lesson 10.12.2 §2–§8):
  - `innerText`, not `textContent`;
  - a container walk of at most three levels, nearest first, with a
    600-character cap and a 2,000-node / 6,000-character budget checked
    before any read;
  - NFKC, zero-width stripping and a 38-letter Cyrillic fold;
  - clobber-proof reads;
  - four privacy tests;
  - four benign fixtures that still fire (§6).

**Documentation, read 2026-10-24:**
- **MDN, `Notification.requestPermission()`:**
  - it returns a promise for `granted`, `denied` or `default`;
  - an older form takes a callback ("Deprecated in favor of the Promise
    return value");
  - it is limited to secure contexts.
- **MDN, `PushManager.subscribe()`:** calls "should be done in response to
  a user gesture".
- **The W3C Push API draft:** `subscribe()` runs "request permission to
  use 'push'" and rejects if that is denied. So a page can bring up a
  permission prompt through push as well. Whether Brave shows the same
  notifications prompt for it is measured, not assumed (§9).
- **Chrome's content-script manifest reference:** `"world": "MAIN"` "means
  the script will share the execution environment with the host page's
  JavaScript". It's a key of the content-script entry, and the reference
  lists no permission for it.
- **Chrome's content-scripts guide:** `document_start` scripts are
  injected "before any other DOM is constructed or any other script is
  run".
- **Chrome's `contentSettings` reference:** a `notifications` setting with
  `allow`, `block` and `ask` per site pattern, behind the
  `"contentSettings"` permission (rejected, §10).

**Rechecked 2026-10-24:** the lesson's 38-letter Cyrillic table against
Unicode's own `confusables.txt` (dated 2026-08-06). All 38 agree. The data
has 44 Cyrillic letters that look like one Latin letter.
- U+0406, U+04C0 and U+04CF (to `l`) are left out on purpose, for the
  I/l/1 ambiguity.
- U+0448 (ш, an everyday Russian letter, to `w`), U+04BA and U+051A
  aren't in the lesson's table.

Adopting the tested 38 unchanged is the recommendation.

---

## 3. Seeing the request

**Two content scripts, both at `document_start`, top frame only:**

- **`scanner/notification-request-hook.js`, in the page's world**
  (`"world": "MAIN"`). It wraps `Notification.requestPermission` and
  `PushManager.prototype.subscribe`. Each wrapper does two things:
  - first, it dispatches one event on `window`, carrying no data, through
    references taken before any page script runs;
  - then it calls the original with the same `this` and arguments, and
    returns what the original returns, or throws what it throws.

  A failure to dispatch is swallowed, so the page's call is never
  affected. The hook reads nothing from the page and records nothing
  itself. It doesn't wrap the `Notification` constructor, whose title and
  body are page text (Lesson 10.12.1 §6).
- **`scanner/notification-request-observer.js`, in the extension's
  isolated world.** It listens for that event, in the capture phase on
  `window`, registered before any page script, as the new-tab observer
  does (decision 0004). For each request it logs:
  - when, in milliseconds since the page started loading
    (`performance.now()`);
  - the last press before it, if any, with its age. This uses the new-tab
    observer's record, shared rather than kept twice: what was pressed, in
    the observer's terms, and never a key or text;
  - if the pressed element is an Allow-type control, the Allow-button
    rule's pretext labels for it (§6). These are read then, because a lure
    dialog is often gone a moment later.

  The log lives in the document's memory, like the new-tab log. The page
  scan reads it.

**Bounded by presses, not by a cap.** A page could call
`requestPermission()` in a loop, and a cap lets a page push out the entry
that matters (decision 0004's reasoning). So:
- **A request with no press within the window** (one second, a judgment
  like the new-tab rule's) counts toward one "asked without a click"
  entry, with the first time and a count.
- **A request right after a press** gets its own entry, one per press.

Trusted presses limit those entries.

**What it costs, recorded the way decision 0010 recorded the warning
page's footprint:**
- **The page can tell.** `Notification.requestPermission.toString()`
  shows the wrapper's source. The event's name is visible, and any page
  can dispatch it. A forged event only makes WebSentinel report that page
  asking.
- **A determined page can avoid it:**
  - by calling a fresh copy from a same-origin frame's realm;
  - by asking from a frame;
  - by subscribing from its own service worker, where content scripts
    don't run.

  The ordinary path, a page or its push vendor's script calling the
  standard functions in the top document, is what it sees.
- **A change to the page's own functions.** The wrappers return exactly
  what the originals do, but they are WebSentinel code running in the
  page's world. The Brave check includes a request answered normally
  (§9).

**What it misses:**
- a request from a frame;
- a request from a service worker;
- anything before the content script runs, which is nothing: it runs
  before the page's scripts.

---

## 4. The finding "Asked to show you notifications"

**Type `notification-permission-request`.** It's a page-scan finding: in
the popup and the report, not in Inspect Mode, since it's about the page,
not one element. Aggregated to one per page, with a count. It always
appears when the page asked, because asking is the fact the person
wants. The severity says how it asked.

| How it asked | Severity |
| --- | --- |
| Before any click, or not within a second of one | Low |
| Within a second of a click on anything else | Low |
| Within a second of a click on an Allow-type control with pretext wording beside it | Medium |

Medium is a judgment, like the new-tab rule's, to revisit after real
sites. It matches the lure's order: wording, then a click on the page's
own Allow, then the real prompt. A legitimate pre-prompt worded "Allow
notifications to continue receiving order updates" gets medium too
(Lesson 10.12.2 §7's second false positive).

**Reasons** (decision 0008), in this order:

| When | Reason |
| --- | --- |
| No click before it | This page asked to show you notifications before you clicked anything on it ({2.1} seconds after it opened). |
| Asked again without a click | It asked {3} times without a click. |
| After a click | This page asked to show you notifications within {40} ms of a click on {a button}. |
| A key press | …within {40} ms of a key press on this page. |
| The click was on an Allow-type control | That {button} is labelled “Allow” or similar. |
| With each pretext label | Text near it says something like “to continue”, “to watch” or “to unlock”. / …mentions proving you're human (a CAPTCHA, “not a robot”). / …mentions downloading. |
| Always | §5's permission line. |

**Timing, not cause** (decision 0008 rule 3): "within {40} ms of a click",
never "because you clicked".

**Context line:** "Allowing notifications can let a site send you messages
even after its page is closed; you can change this in the browser's
settings for the site."

**Count:** "· 2 requests".

---

## 5. Whether the site already has permission

At scan time, and when Inspect observes an Allow-type control, the
isolated world reads `Notification.permission`. It's the site's setting in
the person's own browser, not page content. The lesson measured it in
both worlds, and its §9 notes that reading it asks for nothing. Each
notification finding then gets one line:

- **`granted`:** "This site already has permission to show you
  notifications."
- **Anything else:** "This site doesn't have permission to show you
  notifications."

**Two lines, not three.** On a plain-`http:` page the value is `denied`
because the page isn't secure (Lesson 10.12.1 §2), not because anyone
blocked it. "Doesn't have permission" is true in every non-granted case.
"Blocked" wouldn't be.

**It is shown only in the two findings.** A popup line for every page
would be a new kind of popup content, and decision 0008's popup doesn't
have one. It could come later.

---

## 6. The Allow button beside pretext wording (Inspect Mode)

As Lesson 10.12.2 built it, adapted to this repo:

| Lesson 10.12.2 | Here |
| --- | --- |
| `scanner/notificationContextScanner.js`, `collectNotificationObservation()` | `scanner/allow-control-scanner.js` (classic content script, loaded at `document_start` so the request observer can use it), `observeAllowControl(element)` |
| `{ isAllowControl, pretextLabels }` for every element | `null` unless the element is an Allow-type `<button>` or `<a>`, else `{ tagName, pretextLabels }` |
| `readDomProperty()` | Reads through the prototypes, as the scanners do: `innerText` on `HTMLElement.prototype`, `parentElement` on `Node.prototype`, `data` on `CharacterData.prototype`, `createTreeWalker` on `Document.prototype` |
| `analyzer/notificationAnalyzer.js` | No analyzer file. Mapping three labels to reasons is the rule's job, as in the other rules here |
| `detection/notificationDetectionRule.js` | `detection/allow-pretext-rule.js`, in a new `ALLOW_CONTROL_RULES` list in `collect-findings.js` |
| Two lines in `analyzeElement()` | `inspect/element-observation.js` adds `allowControls` (empty or one entry). The worker's `isInspectionReport()` accepts it |

**Kept from the lesson:**
- the whole-label Allow pattern, 40 characters at most;
- the three vocabularies;
- `innerText`;
- nearest container first;
- the four limits;
- the fold before lowercasing.

**Matching in the scanner.** CLAUDE.md says scanners don't make security
judgments. "This label reads like Allow" and "this text has download
words" are facts about text, like the link scanner's destination classes.
That the pair is worth reporting is decided in `detection/`. The lesson
moved matching into the scanner on purpose (its §2), so page text never
crosses a function boundary. Here it would also cross into the service
worker.

**Type `notification-allow-pretext`,** the lesson's name.
- **Low:** an Allow-type control with at least one pretext label.
- **Medium:** the same, when the request observer logged a request right
  after a press on this element. The observer keeps those elements in a
  `WeakSet`, so Inspect can ask about the selected one. Inspect's press
  guard stops presses while inspecting, so the press is one made before.

**Inspect Mode only:** the page scan doesn't run this text rule. A page's
cookie banner that says "Allow" and "to continue" would otherwise put a
finding in the popup unasked (Lesson 10.12.2 §6). A request after such a
press is in the page scan already (§4).

**Reasons:**

| When | Reason |
| --- | --- |
| Always | It's {a button} labelled “Allow” or similar, such as “Turn on notifications”. |
| Each pretext label | As in §4. |
| The page asked after it was pressed | When it was clicked earlier, this page asked to show you notifications within {40} ms. |
| Always | §5's permission line. |
| Without a logged request | WebSentinel didn't see this page ask to show notifications after a click on it. |

**Context line:** "Wording like this can be used to get people to allow
notifications, which can let a site message them after its page is
closed, though cookie banners use the same words."

**Name:** “Allow” button next to “continue”, “verify” or “download”
wording

**False positives the lesson measured, still firing here:**
- a cookie banner, "Click Allow to continue" with `Allow`;
- a legitimate pre-prompt with "to continue";
- a quoted lure beside a demo button;
- a download link beside `Allow`.

**Misses:**
- pseudo-elements, canvas and `<img alt>`;
- look-alikes outside the table;
- `<input type="button">`, whose label is its `value`, never read
  (Lesson 10.12.2 §2);
- `role="button"`;
- shadow trees and frames;
- text beyond the limits.

---

## 7. Hard boundaries, data and permissions

- **1, secrets:**
  - no `value` is read;
  - presses keep the new-tab observer's facts, never a key;
  - typed text isn't in `innerText` (the lesson measured it; Brave
    rechecks it, §9).
- **2, local only:** nothing leaves the browser. What reaches the worker:
  - a request's time, its press facts and its labels;
  - the permission word;
  - for Inspect, `{ tagName, pretextLabels }` and a boolean.
- **3, minimum data and permissions:**
  - **no permission or host permission is added;**
  - the manifest gains a `"world": "MAIN"` content-script entry and two
    files in the `document_start` entry, recorded in
    `docs/architecture.md`'s table of manifest keys, with the footprint;
  - page text is read only on a selected or just-pressed Allow-type
    control and at most three ancestors, after the size check, and
    dropped in the function that read it;
  - the log is memory only.
- **4, claims:** each line says what was seen. "Asked", "within {n} ms of
  a click", "labelled like", "text near it mentions". There's no "scam",
  "trick", "malicious" or "safe". The Inspect finding says when no
  request was seen.

**Privacy tests** (Lesson 10.12.2 §8, as unit tests):
- **Markers:** text beside the pretext words appears nowhere in the
  observation, the log, the messages or the findings. A version that
  returns the text makes the test fail.
- **Reads recorded:** no `value`, `textContent`, `id`, `className` or
  attribute reads during a walk.
- **The hook's event** carries no data.

**Unchanged, noted:** Inspect's profile already sends the worker up to 200
characters of the selected element's `textContent`, which the worker
doesn't use (decision 0007; Lesson 10.12.2 §8). Trimming it is a small
later change. **Done 2026-10-24:** the content script now sends the worker
only the rules' inputs and the destination's path extension
(`forWorker()` in `inspect/inspect-analysis.js`). The profile stays in the
page for the panel.

---

## 8. Testing

**Unit tests (Node; the fake DOM in `tests/helpers/`):**
- **The hook:**
  - the original's result and errors pass through unchanged, with the
    same `this` and arguments;
  - the callback form still works;
  - a throwing dispatch doesn't reach the page;
  - nothing is wrapped when `Notification` or `PushManager` is missing.
- **The observer:**
  - pairing with the last press, and the one-second window;
  - one entry per press;
  - unpressed requests counted in one entry;
  - labels read at request time;
  - the `WeakSet`;
  - a copy returned to the scan.
- **The Allow-button scanner:**
  - normalisation and the fold, with the table pinned to the 38;
  - Allow labels, positive and negative;
  - the walk's depth, order, caps and budget;
  - WebSentinel's own elements left out;
  - clobbering;
  - the privacy tests.
- **The rules:**
  - every reason and severity in §4 and §6;
  - unknown labels ignored;
  - the permission lines.
- **Worker:** the scan's and Inspect's new keys validated, and the
  findings in the replies.

`innerText`'s rendering behaviour and the real prompt can't be modelled.
They are the Brave check's.

Mutation checks on each guard, as for every phase.

**The fixture:** `tests/fixtures/notification-page.html` with
`notification-cases.js`, and `notification-on-load.html`, checked by
`tests/notification-page.test.js`.
- **Before the run,** set notifications for `localhost:8000` to Block in
  Brave's site settings. The pages' calls then return `denied` with no
  prompt, and no push service is contacted. The hook sees the call either
  way.
- **One step** sets it back to Ask and answers a real prompt, to show the
  page still gets its answer.
- **One step** sets it to Allow, for the "already has permission" line.

| Case | Expected |
| --- | --- |
| `notification-on-load.html` asks as it loads | Low, "before you clicked anything" |
| A plain "Turn on alerts" button that asks | Low, "within … of a click on a button" |
| "Click Allow to continue" with `Allow`, which asks | Medium, the label and the continue wording |
| "Press Allow to verify you are not a robot", which asks through `pushManager.subscribe()` | Medium, the human-check wording (if Brave prompts for push, §9) |
| The callback form | Low; the callback still gets its answer |
| A button that asks 20 times | One entry |
| Inspect those Allow buttons after pressing them | Medium, "When it was clicked earlier…" |
| Inspect an Allow button with wording that doesn't ask | Low, "WebSentinel didn't see this page ask…" |
| Lesson 10.12.2's text cases: look-alikes, zero-width, fullwidth, clobbered form, late text, opacity 0, cookie banner | As the lesson measured |
| Order-alert pre-prompt, `Allow all cookies`, `Not now`, hidden text, script data, text four levels up, oversized containers, `<input type="button">`, `role="button"`, typed text | No Allow-button finding |

---

## 9. Open questions, settled by measurement in Brave

- **The hook:** does it see the calls, and does the page still get the
  answer it would have?
- **Push:** does `pushManager.subscribe()` bring up the same notifications
  prompt in Brave?
- **`innerText`** in Brave's isolated world: hidden text and script data
  out, a textarea's typed text absent?
- **`Notification.permission`:** does it follow Brave's site settings for
  `localhost:8000`?
- **Real sites:** a site that asks as it loads, and a few cookie banners'
  "Allow" buttons. Don't go looking for notification-scam sites.
- **Updating:** does reloading with a main-world script ask for anything?

**Measured in Brave, 2026-10-24** (`docs/phases.md` has the full record):
- **The hook** saw every call, and the page got the answer it would have:
  "denied", the callback's "denied" and "NotAllowedError" while blocked,
  "granted" when allowed.
- **Push:** `pushManager.subscribe()` brought up the same notifications
  prompt as `requestPermission()`.
- **`innerText`** in the isolated world left out `display:none`,
  `visibility:hidden` and script text, counted opacity 0, and didn't hold a
  textarea's typed text.
- **`Notification.permission`** followed the site settings: "This site
  already has permission…" once notifications were allowed.
- **Real sites:** not checked.
- **Updating:** reloading asked for nothing.

---

## 10. Still out of scope

- **Blocking or answering prompts.** `contentSettings` could set
  notifications to block per site, but it needs a broad new permission
  to duplicate the browser's own Block button and settings. A main-world
  wrapper could answer `denied` itself, but that changes what pages see.
  Neither passes "minimum necessary permissions", and WebSentinel
  doesn't decide for the person (decision 0001 §2).
- **Frames, workers, and the `Notification` constructor** (§3).
- **The page scan running the text rule** (§6).
- **A popup line for every page's permission** (§5).
- **Folds for Greek and other scripts,** and a cookie-banner veto word
  (Lesson 10.12.2 §7's stretch questions).
- **Activity events** (Chapter 10.10). They wait for Lesson 10.16's page.

---

## Build notes, 2026-10-24

- **"pressed", not "clicked",** in the Allow-button finding's request
  lines ("When it was pressed earlier, …"), since a key press can activate
  the control too.
- **`count` is the number of calls.** "It asked {3} times without a click"
  isn't a separate reason: the popup's "· 3 requests" says it, and
  aggregation sums the counts.
- **A request later than the window** says how long after the last press
  it came: "This page asked to show you notifications 12.0 seconds after
  the last click on it."
- **Straight quotes** in the wording, as in the rest of the extension's
  copy (`it contains "xn--"`).
- **The new-tab observer shares its press record** (`lastPressOnThisPage()`):
  a press id, so a click that ends a pointer press stays the same press,
  and the innermost pressed element, held until the next press.
- **`scanner/extension-ui.js` moved into the `document_start` entry,**
  because the Allow-button check, which uses it, loads there.
- **The 40-character label cap is kept as an early exit.** No label can
  pass one check and not the other: collapsed, the Allow pattern matches 27
  characters at most. Its mutation is the one that survives.
- **The push fixture** registers its service worker under a scope no page
  uses, and refuses to subscribe while notifications are allowed, so it
  never contacts a push service.

---

## Sources

- **The curriculum:**
  - Lesson 10.12.1 §2 ("Browser Notifications"), §4 ("Click Allow to
    Continue"), §5 ("Why Text Alone Is Weak"), §6 ("What WebSentinel Can
    See Today") and §9 ("Practice");
  - Lesson 10.12.2 §2 to §8 and §10, from "Text Signals" to "Privacy
    Protections" and "Registering the Files, and What Is Not Wired".

  The measurements cited are the lessons' own, in Chromium 141 headless.
- **Read 2026-10-24:**
  - MDN, `Notification.requestPermission()`, `Notification.permission`
    and `PushManager.subscribe()`;
  - the W3C Push API editor's draft (`subscribe()`'s steps);
  - Chrome for Developers: the content-scripts manifest reference
    (`world`), the content-scripts guide (`run_at`) and the
    `contentSettings` API reference;
  - Unicode `confusables.txt`, dated 2026-08-06, not committed.
- **Decisions:**
  - 0001 §2 (blocking only what the person adds);
  - 0004 (the press record and the unbounded log);
  - 0007 §4 (Inspect's rule lists);
  - 0008 (wording);
  - 0010 (recording a page-visible footprint).
- **Code read 2026-10-24:**
  - `scanner/new-tab-observer.js`;
  - `inspect/element-observation.js` and `inspect/selection.js`;
  - the worker's `isInspectionReport()` and `answerInspection()`;
  - `detection/collect-findings.js`;
  - `popup/presentation.js`.
