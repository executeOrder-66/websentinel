# WebSentinel — The Side Panel's Unread Port Error (F41)

**Date:** 2026-12-09
**Status:** Accepted 2026-12-09 ("approve", taken as A for both choices,
§6). Built and measured the same day (Build notes, below). Checked by the
maintainer in Brave and Chrome, 2026-12-12: no Errors button.

**Numbering.** Drafted as 0051. Renumbered 0052 the same day, before
anything was committed: decision 0051 and phase 58 went to the popup's
Settings button, download switch and reload line (flag F40). F41 was free.

**What's open.** Flag F41. The maintainer found it on 2026-12-09, in Chrome,
after the Chrome pass (decision 0046). On `chrome://extensions`,
WebSentinel 1.0.5 (the pass's clean copy) showed an Errors button, with one
error:
- **Message:** "Unchecked runtime.lastError: The page keeping the extension
  port is moved into back/forward cache, so the message channel is closed."
- **Context:** `inspect/side-panel.html?tab=657021494`.
- **Stack trace:** `inspect/side-panel.html?tab=657021494:0 (anonymous
  function)`.

**Why it needs a decision:**
- **It changes an extension file,** `inspect/side-panel.js`.
- **An Errors button tells the person something in WebSentinel failed.**
  Nothing did here. Decision 0027 fixed F19 for the same reason: a page
  Scan Page couldn't reach showed as "Errors" on the extension's card.
- **Nothing in our checks looks at the extensions page at the end.** The
  Chrome pass looked for the Errors button only at its start (decision
  0046, §1). No Brave check looked for it at all.

No lesson covers a port's errors. The panel's port came with decision 0026,
which moved Inspect Mode's panel out of the page. The in-page panel it
replaced was built after Lesson 10.9.1 §3 ("Building the Panel
Container").

---

## 1. What happens now

- **The panel's port** (decision 0026 §3): the side panel page
  (`inspect/side-panel.js`) opens a port to its tab's top frame, where
  `inspect/panel-link.js` answers.
- **Leaving the page:**
  - `pagehide` in the content script stops Inspect Mode, which tells the
    panel `{ status: "stopped" }`;
  - the panel's `close()` says Inspect Mode is off and asks the worker to
    close the panel (`inspect-panel-closed`);
  - the worker switches the tab's panel off.
- **Meanwhile, the browser closes the port.** Since Chrome 123, a page put
  in the back/forward cache has its ports closed, "and the extension will
  receive an `onDisconnect` event" (Chrome's blog, §2.1). The close
  carries the error above.
- **If that close reaches the panel before the panel page is gone,** its
  listener runs: `port.onDisconnect.addListener(close)`
  (`side-panel.js`, line 95). `close()` returns at once, since the panel
  is already closed, and never reads `chrome.runtime.lastError`.
- **So the browser reports it:**
  - the panel's console gets "Unchecked runtime.lastError: ...";
  - the extensions page lists it under Errors.
- **What the person sees:** nothing else changes. The panel closes,
  Inspect Mode stops, and the page comes back from the cache with it off,
  as decision 0026 §3 has it. Only the Errors button is wrong.
- **Decision 0026 measured this close,** with this message, in a
  throwaway extension (§2), and stopped Inspect Mode on `pagehide`
  because of it. It didn't notice that the panel leaves the error unread.

---

## 2. What was read and measured, 2026-12-09

### 2.1 Read

- **Chrome for Developers, `chrome.runtime`:**
  - `Port`'s `onDisconnect`: "Fired when the port is disconnected from the
    other end(s). `runtime.lastError` may be set if the port was
    disconnected by an error. If the port is closed via disconnect, then
    this event is *only* fired on the other end."
  - `lastError`: "If an error is produced, but `runtime.lastError` is not
    accessed within the callback, a message is logged to the console
    listing the API function that produced the error."
- **Chrome for Developers, "Changes to BFCache behavior with extension
  message ports"** (Mingyu Lei; the page gives no date):
  - "Starting in Chrome 123, when a page with an open extension message
    port is stored in BFCache, the underlying message channel is
    proactively closed from the content script side."
  - "As a result, all message ports will be closed, and the extension will
    receive an `onDisconnect` event."
  - It doesn't mention `lastError` or the error's text.
- **Chromium's code** (main branch, from the chromium/chromium mirror):
  - the error's text is in
    `extensions/browser/api/messaging/extension_message_port.cc`;
  - `DispatchOnDisconnectToListeners()` in
    `extensions/renderer/api/messaging/native_renderer_messaging_service.cc`
    sets `lastError`, runs the port's `onDisconnect` listeners, then calls
    `ClearError(v8_context, true)`;
  - `ClearError()` in `extensions/renderer/bindings/api_last_error.cc`
    reports the error "if unchecked": `if (report_if_unchecked &&
    !last_error->accessed()) ReportUncheckedError(...)`. Reading
    `chrome.runtime.lastError` marks it accessed. The same file reads it a
    different way where it must not ("so that we don't trigger
    accessed()").

### 2.2 Measured

**Set-up:**
- **Browsers:** headed Chrome 158.0.8127.108 and Brave on Chromium
  156.0.8078.74, each with a throwaway profile.
- **Extension:** from `main` (`a4b972f`). `extension/inspect/` and
  `extension/background/` haven't changed since 1.0.5 (`5afb83a`).
- **Steps:** open `inspect-page.html` from the maintainer's fixture
  server, press the popup's "Inspect an element" (a real press, sent over
  the DevTools protocol), then move the tab to `base-page.html`, then go
  Back. The panel's console was watched throughout.
- **Predictions** were hashed before each round: `523a7d0050deaf8d` and
  `970ba0d6c7bef470`.

**Round 1, as committed and with §3.1 A:**

| Copy | Chrome | Brave |
| --- | --- | --- |
| As committed | the error in 2 of 4 runs | 0 of 3, and a fourth run timed out |
| §3.1 A | 0 of 1 | 0 of 1 |

- **Every completed run:** the panel was gone within 3 seconds, and Back
  restored `inspect-page.html` from the cache (`pageshow` with
  `persisted`).
- **One prediction failed:** that Brave, as committed, shows the error.

**Round 2, without the race.** Both copies had `panel-link.js`'s
`pagehide` stop taken out (scratch copies only), so the panel was still
open when the browser closed the port. Three runs each:

| `side-panel.js` | Chrome | Brave |
| --- | --- | --- |
| As committed | the error in 3 of 3 | 3 of 3 |
| §3.1 A | 0 of 3 | 0 of 3 |

All five predictions held.

### 2.3 Why it comes and goes

Two things close the panel when the page is left:
- the content script's "stopped", sent in `pagehide`;
- the browser closing the port.

The error shows only when the browser's close reaches the panel page
before the worker has removed it. In Chrome that happened in 2 runs of 4.
In Brave the panel went first in 3 of 3, but Brave isn't immune (round 2).

### 2.4 The other ways of stopping

Measured once in each browser, as committed, watching the page's console
and the panel's. Predictions weren't hashed for this check.
- **The four ways:**
  - the panel's "Stop inspecting";
  - Esc on the page;
  - reloading the page;
  - the worker switching the tab's panel off, which is how the browser's
    own close button and the popup's stop end it.
- **Result:** no error in any of them, in either browser.
- **The content script's own listener:** `panel-link.js` has an
  `onDisconnect` listener too, and nothing reached it with an error in
  these four. On the cache path, its page is frozen, so it doesn't run.

### 2.5 No other source

- **No other `onDisconnect`:** WebSentinel's code has these two listeners
  and no others.
- **No callbacks:** no script calls a `chrome` function with a callback
  (searched 2026-12-09); they use promises, which "do not set this
  property" (§2.1).

### 2.6 Not measured

**The extensions page's list, by script:** read through
`chrome.developerPrivate`, it stayed empty, even in runs where the panel
logged the error. That isn't explained. The maintainer's screenshot shows
the list holding the error, so the extensions page is checked by hand
(§5).

---

## 3. The change

### 3.1 The panel's listener (6a)

**A (recommended): read the error.**

```js
port.onDisconnect.addListener(() => {
  // A page going into the back/forward cache closes the port with an
  // error. Reading it keeps the browser from reporting it (decision 0052).
  void chrome.runtime.lastError;
  close();
});
```

- **It covers every close that comes with an error,** not only the
  cache's: a content script that's gone, for one.
- **Nothing the person sees changes:** `close()` runs as before.
- **`side-panel.js`'s opening comment** says why.

**B: the panel closes its own port when told "stopped".** By the docs
(§2.1), `onDisconnect` then fires only at the other end, so the panel
never hears the browser's close. But that covers the race's usual order
only. A browser close that arrives first, or with no "stopped" before it,
still leaves the error unread. It's more change for less.

**C: no change, an accepted limit.** The panel works. But the Errors
button reads as a fault, and real errors would be lost among these.

**Considered and not needed:** the blog recommends reconnecting when a page
comes back from the cache (`pageshow` with `persisted`). WebSentinel stops
Inspect Mode on `pagehide` (decision 0026 §3), so a restored page has
nothing to reconnect.

### 3.2 The checklists (6b)

**A (recommended): one closing step,** "WebSentinel's card on the
extensions page has no Errors button. If it has one, press Errors and send
a screenshot." It goes in:
- **the release page** (`tests/fixtures/release-page.html`), as step 14,
  with its test;
- **the Chrome pass's checklist** (`docs/chrome-pass.md`), before "What to
  send". Decision 0002's note keeps a Chrome pass as the gate before any
  distribution;
- **CLAUDE.md's review workflow,** step 5's smoke test.

**B: the checklists stay as they are.**

### 3.3 The record

- **Decision 0046** gets a dated note after its pass record: the Errors
  button found after the pass, and this decision.
- **CLAUDE.md's item 53** gets the same, in one line.
- **F41's entry** in `docs/integration-review.md`, written with this
  draft.

---

## 4. Hard boundaries

1. **Secrets:** nothing is read.
2. **Local-first:** nothing is sent.
3. **Permissions:** none added.
4. **Claims:** no wording WebSentinel shows changes. The new step is a
   test page's text.

---

## 5. Testing

- **Node:**
  - **The listener reads the error** (`tests/side-panel-page.test.js`).
    The fake port's close can carry an error, which the fake
    `chrome.runtime.lastError` gives only while the listeners run and
    records when it's read. When the port closes with an error, the
    listener reads it. The panel still says Inspect Mode is off and asks
    the worker once.
  - **A close without an error** works as before.
  - **With 6b A,** the release page's step 14 is checked by its test.
  - **Mutation check:** taking the line out fails the first test.
- **Headed, predictions hashed first:**
  - round 2's pair again, with the built file, in Chrome and Brave, three
    runs each;
  - as built, in Chrome, five runs.
- **The maintainer's check:**
  - **in Brave,** with this branch's extension: start Inspect Mode on a
    page, then leave it from the address bar and go Back, five times. A
    press on a link only inspects it while Inspect Mode is on. Afterwards
    the extensions page shows no Errors button. Since Brave rarely showed
    the error before, this confirms nothing broke; round 2 is the
    evidence for the fix;
  - **in Chrome, optional:** the same five times. As committed, Chrome
    showed the error in about half of the runs.

---

## 6. The maintainer's choices

- **6a, the panel's listener:**
  - **A (recommended): read `chrome.runtime.lastError`** in the panel's
    `onDisconnect` listener;
  - **B: the panel closes its own port** when told "stopped"; it covers
    the usual order only;
  - **C: no change,** F41 closed as an accepted limit.
- **6b, the checklists:**
  - **A (recommended): a closing step** about the Errors button, in the
    release page, the Chrome pass's checklist and the review workflow;
  - **B: no change.**

---

## 7. Not in it

- **Reconnecting after a restore** (§3.1).
- **The content script's listener:** measured clean (§2.4).
- **Other browsers** than Chrome and Brave (decision 0002).

---

## Sources

Read 2026-12-09.

- Chrome for Developers, "chrome.runtime"
  (developer.chrome.com/docs/extensions/reference/api/runtime): `Port`'s
  `onDisconnect` and `lastError`.
- Chrome for Developers, "Changes to BFCache behavior with extension
  message ports"
  (developer.chrome.com/blog/bfcache-extension-messaging-changes).
- Chromium, `extensions/browser/api/messaging/extension_message_port.cc`,
  `extensions/renderer/api/messaging/native_renderer_messaging_service.cc`
  and `extensions/renderer/bindings/api_last_error.cc`, main branch, from
  the chromium/chromium mirror on GitHub.
- Decision 0026 §2 (the close measured in Brave) and §3 (the design).
- **Measured:** headed Chrome 158.0.8127.108 and Brave on Chromium
  156.0.8078.74, throwaway profiles:
  - round 1: in Chrome, 4 runs as committed and 1 with §3.1 A; in Brave,
    3 as committed (a fourth timed out) and 1 with §3.1 A;
  - round 2: 6 runs in each browser;
  - the stop paths: 1 run in each browser;
  - not counted: two Chrome runs my script broke before giving a result,
    and the Brave run that timed out.

## Build notes, 2026-12-09

Approved as A for both choices, and built as §3 has it.

- **`inspect/side-panel.js`:** the close listener reads
  `chrome.runtime.lastError`, then calls `close()`. It reads the error
  before the `closed` check, so it's read even when the page's "stopped"
  closed the panel first. The file's opening comment says why.
- **Node** (`tests/side-panel-page.test.js`):
  - **The fake:** a port's close can carry an error. The fake
    `chrome.runtime.lastError` gives it only while the close listeners
    run, and records it as unread if none of them read it.
  - **Two tests:** a close with the error; and one after "stopped", the
    order Chrome showed it in.
  - **A third** shows the fake reports an error nobody reads.
  - **The close without an error** now also checks that nothing is left
    unread.
  - **Mutation check:** taking the line out fails the two new tests and
    nothing else.
- **The release page:** step 14, "The extensions page, last", with a test
  in `tests/release-fixture.test.js`.
  - **The counts:** the step's three elements raise the page's own counts,
    which its tests check. Steps 3 and 4 now say 156 parts of the page,
    not 153. Step 10, with `?veil`, says 159, not 156.
  - **Earlier records keep their numbers:** the release decisions and
    decision 0046 record 153.
- **`docs/chrome-pass.md`:** §9, and step 14 is left to it.
- **CLAUDE.md:** review step 5, item 53 and item 59.
- **Decision 0046:** a dated note after its pass record.
- **Tests:** 1,995 pass. That's the 1,991 on `main`, plus three panel tests
  and one release-page test.

**Measured** in headed Chrome 158.0.8127.108 and Brave on Chromium
156.0.8078.74, with throwaway profiles and §2.2's steps. Predictions were
hashed first: `72a4811693579a5c`. "Without the race" means both copies
had `panel-link.js`'s `pagehide` stop taken out, in scratch copies only,
as in round 2.

| Copy | Chrome | Brave |
| --- | --- | --- |
| `main`'s `side-panel.js`, without the race | the error in 3 of 3 | 3 of 3 |
| This branch's `side-panel.js`, without the race | 0 of 3 | 0 of 3 |
| This branch's extension, unchanged | 0 of 5 | not run |

- **The predictions:** all six held.
- **Every run:**
  - completed at the first attempt;
  - the panel was gone within 3 seconds;
  - Back restored `inspect-page.html` from the cache.
- **What the unchanged runs show:** Chrome showed the error in 2 of 4 runs
  before the change. 0 of 5 afterwards fits that, but five runs of a race
  prove little on their own. The runs without the race are the evidence.
- **Not measured, as in §2.6:** the extensions page's own list. The runs
  read the panel's console. The maintainer's check (§5) looks at the
  extensions page.

## The maintainer's check, 2026-12-12

- **The report:** "no errors in both brave and chrome", with three
  screenshots.
- **Brave, Inspect Mode:** on `inspect-page.html`, the panel beside the
  page showed "Download the setup":
  - "Unusual link address", at Medium;
  - its destination, `127.0.0.1:8443/setup.zip`;
  - no "token=abc", as the page asks.
- **`brave://extensions` and `chrome://extensions`:** WebSentinel 1.0.5,
  with no Errors button.
  - Both cards give the ID `miloaffmmdodelcgejmppnkponighmdj`.
  - That's this branch's `extension` folder: an unpacked extension's ID
    comes from its path.
- **Not stated:** how many times the page was left while inspecting. §5
  asked for five.

F41 is resolved.
