# WebSentinel — New-Tab Observation Phase

**Date:** 2026-10-12
**Status:** Accepted 2026-10-12 by the maintainer, as written.
**Amends:** decision 0003 §6, which defers "Click listeners and navigation
observation (Chapter 10.14)" to "a later phase, with its own record". This
is that record, for one part of it.

This record proposes observing **one** kind of navigation: a new tab opened
from a page shortly after a press on that page. It takes ideas from Lessons
10.14.1–10.14.2 but not their design, for reasons given in §1. Lesson
citations are to the copies in `curriculum/`: Lesson 10.14.1 read in full
earlier in this phase and §3–§10 re-read on 2026-10-12, Lesson 10.14.2 read
in full on 2026-10-12.

---

## 1. Why, and why not the lesson's design

**The case.** On thepiratebay.org, a press anywhere opens a new tab
(`docs/phases.md`, 2026-10-12). The page has one `mousedown` listener on
`document`, its source is obfuscated, and there is no layer at the press
point. Overlay detection can't see it, and reading the handler's source
can't decide it. What can be observed is the behaviour: a tab opened right
after a press.

**What Lesson 10.14.2 builds would not catch it.** Three reasons:

- **It builds no rule.** Lesson 10.14.2 §1 ("What This Lesson Builds")
  declines one, because its labels don't separate harmless from hostile
  flows. Nothing it stores is displayed (§8, "Keeping the Result, Registering
  the Files, and the Permission").
- **Its labels can't tell this case from a link meant to open a new tab.** A
  `mousedown` handler calling `window.open()` would be recorded through its
  opener route as input `recent`, browser flag `unknown`, confidence
  `medium`. A plain `target="_blank"` link gives the same record (F7, §5,
  "Matching Navigation Events"; §6, "Correlation Confidence"). §9
  ("Limitations"): "Labels carry no destination. A click-anywhere page, a
  timer and a benign button share labels."
- **It keys the record on the new tab** and deletes it when that tab closes
  (§8). Here the new tab is the ad, which is closed at once, and the page a
  scan would look at is the opener.

**What's missing is what was pressed.** A tab that opens after a press on a
link set to open new tabs is expected. One that opens after a press on the
site's logo is not. So this phase records the pressed element's kind and
the press's button and modifier keys — labels, never text or a URL — and
turns the combination into a finding.

**Not built: the same-tab pairing.** Lesson 10.14.2's departure/arrival
pairing, for navigations within one tab, doesn't bear on this case, and most
of its measured failures are in it: departures lost while the page parses or
the worker is stopped, and false pairs after a 204 answer or a download (§5;
§7, "Avoiding False Causation Claims"; §9).

---

## 2. What gets built

| Part | Here | From the lessons |
| --- | --- | --- |
| Press recorder and new-tab log | `scanner/new-tab-observer.js`, a content script in its own manifest entry at `document_start`, top frame only | Lesson 10.14.2 §3 ("Recording Interaction"): the listeners, `isTrusted`, `document_start` |
| Tab-created relay | `background/service-worker.js`: a top-level `chrome.tabs.onCreated` listener | Lesson 10.14.2 §5, route 2 |
| Observation | `scanPage()` gains `newTabs`, read from the observer | — |
| Rule | `detection/new-tab-after-press-rule.js`, finding type `new-tab-after-press` | Not in the lessons (§1) |
| Presentation | a label in `popup/presentation.js` | — |

**How it works.**

1. **The observer remembers the last trusted press.** It listens for
   `pointerdown`, `click` and `keydown` on `window`, in the capture phase,
   registered at `document_start` before any page script runs (Lesson
   10.14.2 §3: all three, because a page can act on `pointerdown` before a
   `click` exists). Untrusted events are ignored: MDN's `Event.isTrusted` is
   `false` for events a page dispatches. For the last press it keeps the
   time from `performance.now()`, the monotonic clock (Lesson 10.14.2 §4,
   "Recording Timestamps"), and the facts below. It keeps one press, the
   latest, overwritten each time.
2. **The worker tells the opener.** When a tab is created with an
   `openerTabId` and isn't incognito, the worker sends the opener's top frame
   a message saying a tab was opened from it: `chrome.tabs.sendMessage(openerTabId,
   { type: "tab-opened-from-here" }, { frameId: 0 })`, failures ignored. It
   reads `openerTabId` and `incognito` from the tab and nothing else.
3. **The observer logs it.** On that message (from this extension only), if
   the last press was at most `NEW_TAB_PRESS_WINDOW_MS` ago, it adds an entry
   to its log: the press facts and the age in whole milliseconds. Otherwise
   nothing is logged.
4. **The scan reads the log.** `scanPage()` copies the log into the
   observation as `newTabs`. Detection decides.

**The log lives in the page document's memory, in the extension's isolated
world, not in storage.** It is born and dies with the document, so a scan
only ever sees new tabs opened from the page being scanned: no clearing on
navigation, no cross-site leftovers, and nothing written until the scan
itself is stored as now. A back-forward-cache restore brings the same
document back, log included, which is correct.

**Press facts.** All observations, none of them judgments (the rule judges):

| Field | Value |
| --- | --- |
| `kind` | `"pointer"` or `"key"` |
| `button` | `MouseEvent.button` for a pointer press (0 main, 1 middle, 2 right — MDN), `null` for a key |
| `modifiers` | `true` if Ctrl, Meta, Shift or Alt was held |
| `tagName` | the pressed element's tag, lowercase (from `composedPath()`, so presses inside open shadow roots count) |
| `link` | for the nearest `a[href]` or `area[href]` on the path: `{ target }`, its effective target — its own `target`, else the document's first `<base target>`, else `""`; `null` if none |
| `control` | the tag of the nearest `button`, `input`, `select`, `textarea`, `label`, `summary` or `option` on the path, or `null` |
| `submitTarget` | for a press on a submit control in a form, the effective target of that submission (`formtarget`, else the form's `target`, else `<base target>`), or `null` |
| `ageMs` | press to log entry, whole milliseconds |

**Never read: the key.** For `keydown` only the modifier flags are read,
never `key` or `code`. A press recorder that read keys in a password field
would be a keylogger (hard boundary #1).

**Reads go through prototypes,** as the form and overlay scanners do. A
`<form>` with `<input name="target">` or `<input name="closest">` replaces
`form.target` or `form.closest()` with that control; Lesson 10.11.1 §6
("Form Properties Can Be Clobbered") measured both among about thirty
members a named control replaces, and its rule is to read "through the
prototype instead".

**Identical entries coalesce** into one with a `count`, keeping the shortest
age. There is no positional cap, for the reason in decision 0003 §5 (a cap
lets a page hide the entry that matters). Growth is bounded by real presses:
a new tab needs a user gesture (MDN `Window.open()`: "a separate user gesture
event is required for each `Window.open()` call").

**The rule.** For each logged entry, within the window:

| Press | Finding |
| --- | --- |
| Not the main button, or a modifier held (Ctrl/Cmd-click, middle-click, right-click and "Open link in new tab", Shift-click) | none: the person may have asked for a new tab |
| On a link, or a submit control, whose effective target isn't `""`, `_self`, `_parent` or `_top` | none: the browser opens new tabs for those itself |
| On another form control | none: sign-in popups and "open in new window" buttons open tabs from buttons routinely |
| On a link that opens in the same tab | **low** |
| On nothing interactive (an image, text, a video, the page background) | **medium** |

One finding type, with its count. Medium matches the overlay rule's base
severity; the link row is low because `<a href="#" onclick="window.open(…)">`
share links are a common harmless pattern. These are judgments, recorded as
such, to be revisited after the real-site rescans (§5).

**Reasons state the facts and the limit.** Draft copy, to be checked
against hard boundary #4 when built:

- "A new tab opened 35 ms after a press on an element of type "img" on
  this page."
- "The press wasn't on a link or a form control." / "The press was on a
  link that opens in the same tab."
- "This happened 3 times since the page loaded." (when the count is above 1)
- "This records the timing, not the cause, and WebSentinel doesn't read the
  new tab's address."

Popup label: "New tab opened after a press on this page". Never "pop-under",
"hijacked", "forced" or "malicious": it says "after", which is timing, and
Lesson 10.14.2 §7's rule that a sentence "never says 'caused', 'because' …"
applies.

**The window.** `NEW_TAB_PRESS_WINDOW_MS`, starting at 1,000 ms. Lesson
10.14.2 uses 5,000 ms for "recent" input and calls it a judgment (§4). A
window that short in this rule makes a press long before an unrelated tab
(a bookmark opened in a new tab, say) less likely to be paired. It includes
messaging time, because the age is taken when the worker's message arrives.
To be measured (§5).

**Build notes, 2026-10-12.** Three changes from the text above, made while
building, none of them to scope:

- **The window is applied by the rule, not the observer.** Step 3 above has
  the observer log only presses within the window. A threshold is a
  judgment, and scanners don't judge (CLAUDE.md), so the observer logs
  every tab with its press's age, or with no press, and
  `NEW_TAB_PRESS_WINDOW_MS` lives in the rule.
- **Entries aren't coalesced.** Merging identical presses and keeping the
  shortest age would have merged a 20 ms entry with a 50 s one into a count
  of 2, inside the window. The log is a plain list; it is still uncapped
  and still bounded by gestures.
- **Targets follow HTML's "get an element's target"**, read from the
  attributes: a `target` (or a submitter's `formtarget`) that is present,
  even empty, wins over `<base target>`. The reflected properties return
  "" for both absent and empty, so they can't tell the cases apart.

---

## 3. Testing

- **Unit tests in Node,** as for every phase: the observer in the `node:vm`
  sandbox with fake trusted and untrusted events and a fake `chrome`; the
  rule as a pure function over every row of the table above; the worker's
  `onCreated` relay with a fake `chrome`, including incognito and a missing
  `openerTabId`.
- **A fixture page,** `tests/fixtures/new-tab-page.html` with its own test,
  one case per address as `overlay-page.html` does. Every tab it opens goes
  to a second local fixture page, so nothing leaves localhost. Cases:
  - a `document` `mousedown` handler calling `window.open()`, the Pirate Bay
    pattern: press on text → medium;
  - the same handler, press on a same-tab link → low;
  - a button whose click handler calls `window.open()` → none;
  - a `target="_blank"` link → none; a link under `<base target="_blank">`
    → none; a form with `target="_blank"` → none;
  - Ctrl/Cmd-click, middle-click and the context menu on a plain link → none
    (manual only: Node can't press keys in the browser's interface);
  - forged `pointerdown`/`click` events with no real press, then a timer's
    `window.open()` → none (if the browser blocks the popup, the case says
    so);
  - a form with `<input name="target">` (clobbering) → the scan completes.
- **Brave smoke test** before merge, with the fixture cases' expected popup
  text on the page, and a rescan of thepiratebay.org and the other
  2026-10-12 sites, pressing on the page and scanning after.

---

## 4. Permissions and data

**No new permission.** `chrome.tabs.onCreated`, `Tab.openerTabId` and
`chrome.tabs.sendMessage()` need none: Chrome's tabs reference says the
`"tabs"` permission concerns four sensitive properties (`url`, `pendingUrl`,
`title`, `favIconUrl`), and `tabs.onRemoved` and `tabs.sendMessage()` already
work here without it. The manifest gains one content-script entry (the
observer, `run_at: "document_start"`). The permission ledger doesn't change.

**What the worker must not read.** Our `<all_urls>` host access is a host
permission, and Chrome's tabs reference says host permissions "allow an
extension to read and query a matching tab's four sensitive tabs.Tab
properties". So a `Tab` from `onCreated` may carry the new tab's `url` or
`pendingUrl` even without `"tabs"`. That explains Lesson 10.14.2 §8's
finding that `sender.tab` carried a `url` in its lab. The relay reads
`openerTabId` and `incognito` only, and a test fails if it reads anything
else.

**Amended 2026-10-19** by `0009-popup-blocking-phase.md` §3: the relay
still reads only these. Pop-up blocking now reads a page-opened tab's
`pendingUrl` and `url`, for at most its first page load, and keeps
neither. The new-tab finding doesn't use them.

**Hard boundaries.**

1. *No secrets:* the observer never reads `key`, `code`, field values or
   text. A press is reduced to the facts in §2.
2. *Local-first:* nothing leaves the extension. The one new message goes
   from the worker to a content script in the same browser.
3. *Minimum data:* no URL, no address, no title, from either tab. The new
   tab's destination is deliberately not known (§7).
4. *Calibrated claims:* "after", not "caused"; the reasons say what wasn't
   seen.

---

## 5. Open questions, to settle by measurement

- **Does Brave give `openerTabId` for these tabs?** Lesson 10.14.1 §6
  ("New Tabs") measured it as set in all four ways of opening a tab, in
  Chromium 141 headless on Linux. Not measured in Brave.
- **Do the scanner files see the observer's log?** They run in a different
  manifest entry and at a different time. Chrome's content-scripts page says
  "each extension run[s] in its own isolated world", which implies one
  shared world per extension per frame, but doesn't say so outright. To be
  confirmed in Brave; if not, the observer answers a message instead.
- **A press on a same-tab link that also navigates the opener.** If the old
  document is gone before the worker's message arrives, the new one has no
  press and logs nothing (a miss, not a false report). How often, unmeasured.
- **The window.** Measure press-to-log ages on the fixture and on the real
  sites, then fix the constant.
- **Real-site false reports.** Sites whose clickable cards open new tabs from
  script would get a medium finding. Rescans of the 2026-10-12 sites plus a
  few ordinary ones will show whether the severities hold.
- **ARIA roles.** A `div` with `role="button"` counts as "nothing
  interactive" in this proposal, since a page could otherwise put the role
  on `<body>` and escape the rule. If that turns out noisy on real sites,
  revisit.

---

## 6. Still out of scope

- **Presses inside iframes.** The observer runs in the top frame only, so a
  tab opened from an ad iframe, or a video player in a cross-origin frame,
  isn't seen. That is a likely pattern on streaming sites. Seeing it means
  observers in every frame and a way for the top-frame scan to learn about
  them: a later step, with its own amendment.
- **Same-tab navigation pairing** (Lesson 10.14.2's departure/arrival design):
  see §1.
- **`webNavigation`.** Lesson 10.14.2 §8 declines it, and so does this: its
  warning is "Read your browsing history.", and its `onCreatedNavigationTarget`
  adds the source frame, which `openerTabId` doesn't give, but nothing this
  phase needs.
- **Blocking or closing the tab.** Awareness only. Acting on a navigation is
  Chapter 10.15's subject.
- **Re-scanning automatically.** The finding appears in the next scan of the
  opener page, like every other finding.

---

## 7. Alternatives considered

- **Port Lessons 10.14.1–10.14.2 as written.** Rejected for the three reasons
  in §1: no finding, labels that don't separate the case, and records kept
  on the tab that closes.
- **Compare the pressed link's address with the new tab's address.** With
  host permissions the worker could read `pendingUrl`, and a match would
  separate "the link's own tab" from "a different tab after a link press".
  Rejected: it means the worker reading the address of every new tab the
  person opens, which is browsing activity even if never stored (hard
  boundary #3).
  **Amended 2026-10-19:** pop-up blocking needs that read, and decision
  0009 §3 accepts it within limits. The finding still doesn't compare
  addresses.
- **Read the page's listeners.** The Pirate Bay diagnostic showed why not:
  obfuscated source, and `getEventListeners()` exists only in DevTools.
- **Records in `chrome.storage.session`, as Lesson 10.14.2 keeps them.** The
  document's own memory is narrower and needs no cleanup (§2).

---

## Sources

- Lesson 10.14.1 §3–§10 and Lesson 10.14.2 (`curriculum/`, read 2026-10-12);
  Lesson 10.11.1 §6 ("Form Properties Can Be Clobbered").
- Chrome for Developers, checked 2026-10-12:
  - `chrome.tabs` reference (sensitive properties, host permissions,
    `openerTabId`: "This property is only present if the opener tab still
    exists.", `onCreated`, `sendMessage()` `frameId`):
    https://developer.chrome.com/docs/extensions/reference/api/tabs
  - `chrome.runtime` reference (`MessageSender.tab`: "This property will only
    be present when the connection was opened from a tab (including content
    scripts)"): https://developer.chrome.com/docs/extensions/reference/api/runtime
  - Content scripts (isolated worlds, `document_start`):
    https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- MDN, checked 2026-10-12: `Window.open()` (popup blockers),
  https://developer.mozilla.org/en-US/docs/Web/API/Window/open; `MouseEvent.button`,
  https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/button.
  `Event.isTrusted` and `Performance.now()` as quoted in Lesson 10.14.2 §3–§4;
  not re-read for this draft.
- `docs/phases.md`: real-site scans and the Pirate Bay diagnostic,
  2026-10-12.
