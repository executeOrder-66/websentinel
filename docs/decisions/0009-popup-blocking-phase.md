# WebSentinel — Pop-up Blocking Phase

**Date:** 2026-10-19
**Status:** Accepted 2026-10-19 by the maintainer ("choice a"): as drafted,
with §5's optional note on the new-tab finding.
**Amends:**
- Decision 0005 §2: "`$popup` rules are skipped (2,958 in EasyList)…
  That is a later decision, not a conversion detail."
- Decision 0004 §4 and §7: the worker reads a new tab's `openerTabId` and
  `incognito` only, and reading its address was rejected as "browsing
  activity even if never stored (hard boundary #3)." §3 below asks to
  change that, within limits.

The maintainer asked for this on 2026-10-19. No lesson covers pop-up
blocking. The record rests on:
- Chrome's documentation, read 2026-10-19;
- Adblock Plus's filter documentation, which defines `$popup`;
- measurements already in the curriculum: Lesson 10.14.1 §6 ("New Tabs")
  and Lesson 10.15.2 §3 ("What Cannot Be Intercepted Perfectly") and §5
  ("What a Manifest Change Would Cost").

---

## 1. What the list asks for

Adblock Plus defines `$popup` as "Pages opened in a new tab or window",
with the note "Pop-ups load normally unless a filter names this option."
A `$popup` rule names the address the new tab opens, not the page that
opens it.

Counted on the pinned EasyList (`202610131011`), 2026-10-19. EasyPrivacy
has none.

| Kind | Lines | Example |
| --- | --- | --- |
| A domain, nothing else | 2,684 | `\|\|vaitotoo.net^$popup` |
| Other block rules: a domain with a path or option, or a pattern | 239 | `&popunder=$popup`, `/AdServer/*$popup,third-party` |
| Exceptions | 42 | `@@\|\|accounts.google.com^$popup` |
| Regular expressions | 4 | `/^https?:\/\/146\.59\.211\.(\d){1,3}.*/$popup,third-party` |

Of these, 55 carry `$domain=` (which opening sites it applies on) and 56
carry `$third-party`. One rule has no pattern at all:
`$popup,third-party,domain=1337x.buzz|…|ytmp3.sh`. It covers every
pop-up to another site from about 170 streaming and file-hosting sites.
Seven are `$document,popup` and one is `$popup,subdocument`. Only their
pop-up part applies here.

That's 2,969 lines in all. 0005's 2,958 is the conversion report's count
for "option `$popup`". The other 11, the seven `$document,popup` lines and
the four regular expressions, were counted under `$document` and
"regular expression".

Bundled, the rules come to about 65 KB.

---

## 2. What Chrome allows

**`declarativeNetRequest` can't do it.** Its resource types are
`main_frame`, `sub_frame`, `stylesheet`, `script`, `image`, `font`,
`object`, `xmlhttprequest`, `ping`, `csp_report`, `media`, `websocket`,
`webtransport`, `webbundle` and `other`. None of them means "opened as a
pop-up", and the reference doesn't mention pop-ups. A `main_frame` block
has two problems:
- it would also stop a person who goes to the address on purpose (0005 §2);
- it closes nothing: the new tab would stay open on Chrome's "blocked"
  page.

**Blocking `webRequest` is gone.** Lesson 10.15.2 §3 measured that it is
dropped silently for an unpacked extension, and Chrome's reference says
it is "no longer available for most extensions."

**So the tab is closed after it opens.**
- **Spotting it:** `tabs.onCreated` gives the new tab's `openerTabId`.
  Lesson 10.14.1 §6 measured it set for all four ways a page opens a tab:
  a `_blank` link, a `_blank` link with `noopener`, `window.open()`, and
  `window.open()` with `noopener`.
- **Reading its address:** the tab's `pendingUrl` ("The URL the tab is
  navigating to, before it has committed") and `url`. Our
  `host_permissions: ["<all_urls>"]` makes both readable. Chrome's
  reference says host permissions "allow an extension to read and query a
  matching tab's four sensitive tabs.Tab properties", and Lesson 10.15.2
  §5 measured addresses readable that way without `tabs`.
- **Closing it:** `chrome.tabs.remove()`, which "Closes one or more tabs".
  The reference names no permission for it, so that is confirmed in Brave.

**This is a reaction, not prevention.** Lesson 10.15.2 §3 measured that a
destination's server still received the request (28 to 30 runs of 30)
even when the worker answered at once. So the person may see a tab
appear and close. The pop-up's server has its request and whatever the
browser sent with it. The wording therefore says "closed", never
"blocked" or "stopped".

**Why the worker, and not a content script in the new tab.** A content
script could check its own address, and the worker would never see one.
But a listed address is usually an ad server that redirects onward. The
first page a content script runs in is the redirect's target, which the
list doesn't name. Only the worker sees the address the tab was opened
with.

**Why not `webNavigation`.** Its `onCreatedNavigationTarget` reports the
same new tab and opener, and also the opening frame. Lesson 10.15.2 §5
measured that it adds no install-warning line here. But nothing in this
phase needs the frame, and least privilege still applies.

---

## 3. What the worker would read: the trade to approve

**From which tabs.** Every tab with an `openerTabId` and not in a private
window. That includes tabs the person opens on purpose from a page:
- a middle-click or Ctrl-click;
- "Open link in new tab";
- a `_blank` link.

The worker can't tell those from a pop-up without reading the address.
`openerTabId` is set for all of them (§2), and pressing the page proves
nothing, because pop-ups also need a press: MDN says "Popup windows must
be opened in direct response to user input" (quoted in Lesson 10.15.1
§6). So a person who deliberately opens a listed address in a new tab
from a page will see it closed. The lists' definition, "Pages opened in a
new tab or window", has the same reach.

**What, and for how long.**
- **From the new tab:** `id`, `openerTabId`, `incognito`, `pendingUrl` and
  `url`, never `title` or `favIconUrl`. They are read from the moment it
  opens until its first web page (`http:` or `https:`) finishes loading,
  or 30 seconds, whichever comes first.
- **A tab that starts blank:** it stays watched, because a pop-up script
  may open `about:blank` and send it on.
- **From the opener:** its `url`, once. It's needed for `$domain=`, for
  `$third-party` and for the per-site switch.

**What is done with it.** Each address is matched in memory and dropped.
- **Never kept:** it isn't stored, logged or sent, and it isn't passed to
  any content script.
- **Kept:** the times of closures, per opening tab, in
  `chrome.storage.session`. They're numbers only, for the summary (§5).
  They go when the tab closes, as scan reports do.
- **Enforced by tests:** they fail if a storage write or console line
  contains an address.

**What this costs.** It is the browsing activity 0004 §7 declined to read.
The difference is that 0004 wanted the address to improve a finding, and
this feature can't work without it. The addresses include query strings,
because rules like `&popunder=` match them. Those may carry tokens, which
is why "never kept" is enforced by tests and not just promised.

**If you'd rather not:** §8 has a narrower version, and leaving it out
costs only this feature.

---

## 4. Matching

**The converter** writes `extension/blocking/popup-rules.json` from the
same `parseLine` the network rules use:
- `urlFilter`, `requestDomains`, `initiatorDomains`,
  `excludedInitiatorDomains`, `domainType` and `isUrlFilterCaseSensitive`;
- domains grouped as they are now;
- exceptions kept apart.

The conversion report gains the pop-up counts, and the extension still
loads plain files.

**The matcher**, `extension/blocking/popup-rules.js`, is a pure module for
the worker. It follows Chrome's documented `urlFilter` meaning:

| Character | Chrome's meaning |
| --- | --- |
| `*` | "Matches any number of characters." |
| `\|` | "If used at either end of the pattern, specifies the beginning/end of the url respectively." |
| `\|\|` | "specifies the start of a (sub-)domain of the URL." |
| `^` | "matches anything except a letter, a digit, or one of the following: `_`, `-`, `.`, or `%`", and "the end of the URL" |

Matching is case-insensitive unless the rule says otherwise. Plain
domains go in a set, checked for the host and each parent domain. The
other ~250 rules are compiled once into regular expressions. A check
costs microseconds, and only a new tab triggers one.

**Options.**
- **`$domain=`:** compared with the opening page's host, subdomains
  included, as `initiatorDomains` is.
- **Exceptions:** an exception beats a block, as in the lists and in
  Chrome's own "allow > block".
- **`$third-party`:** Chrome compares sites, and WebSentinel has no Public
  Suffix List. It counts two hosts as the same party when their last two
  labels match, and compares IP addresses whole. That errs toward
  "same party", which means not closing. For example, `example.co.uk` and
  `other.co.uk` count as the same party, so a pop-up between them stays
  open. A pop-up within one site is never closed for `$third-party`.
- **Regular expressions are kept this time.** 0005 skipped them because
  the lists write JavaScript's dialect and Chrome reads RE2. This matcher
  is JavaScript, so the dialect matches. There are four, short ones.
- **Not applied:** `$document` exceptions on the opening page. 0005 skips
  them for network blocking too, so the two agree.

---

## 5. The switch, the summary and the badge

**The per-site switch.** Nothing is closed when the opening page's site is
switched off. Nothing is closed when the pop-up's own site is switched
off either, since the person chose to let that site work. Both are read
from the same dynamic rules as now.

**The popup's summary** adds a sentence for closures since this page
started (the same `startedAt` as the request count):
- "Closed 1 tab this page opened: its address is on EasyList's pop-up
  list."
- "Closed 2 tabs this page opened: their addresses are on EasyList's
  pop-up list."

It's shown even when the request count couldn't be made. The panel's
note that the lists, not WebSentinel, decide what counts as an ad
already covers it.

**The badge.** `setExtensionActionOptions({ tabUpdate: { tabId, increment:
1 } })` adds each closure to Chrome's per-tab count on the opening tab.
Chrome describes it as "The amount to increment the tab's action count
by." Brave confirms whether it shows alongside the automatic count, and
whether it resets when the page changes.

**Optional: the new-tab finding says so.** Phase 9 reports "A new tab
opened…" after a press. When WebSentinel closed that tab, the person
otherwise has no way to connect the two. The worker would tell the
opener's observer "the tab was closed", with no address. The finding
would then add: "WebSentinel closed that tab: its address is on
EasyList's pop-up list." Its severity wouldn't change, because the page
still opened a tab after a press. I recommend it.

---

## 6. Hard boundaries

1. **No secrets.** No field is read. A pop-up's address may carry a token
   in its query string. It is held only while it's matched, and §3's tests
   enforce that.
2. **Local-first.** The rules are bundled and nothing leaves the browser.
3. **Minimum data.** §3: two tabs' addresses, for at most one page load,
   kept nowhere. It's a change to 0004 §4, made here and in
   `docs/architecture.md` in the same commit.
4. **Calibrated claims.** "Closed" and "on EasyList's pop-up list". Not
   "blocked a malicious pop-up", and not "prevented".

**Permissions: none added.** `docs/architecture.md`'s ledger row for
`host_permissions` says "The worker reads none of them". That row and the
note on APIs used without a permission are rewritten to say what §3 reads.

---

## 7. Testing

**Unit tests (Node):**
- **The converter:** counts, each option, grouping, the
  `$document,popup` lines, exceptions and regular expressions.
- **The matcher:** each special character, case, exceptions, `$domain=`
  with and without `~`, the `$third-party` approximation (including
  `co.uk` and IPs), and the empty-pattern rule.
- **The worker,** with the fake `chrome`:
  - a match at creation, and a later address;
  - `about:blank` that moves on;
  - the end of the watch;
  - each side switched off;
  - private and opener-less tabs ignored;
  - the badge increment, and the summary count by `startedAt`;
  - Phase 9's relay still sent;
  - no address in storage or the console.
- **The popup:** the wording for one and for more than one.

**The fixture:** `tests/fixtures/popup-page.html` with `popup-cases.js`,
read by `tests/popup-page.test.js`. Every address is on the fixture
server. Each case matches a real EasyList rule that applies on
`localhost`:

| Case | Expected |
| --- | --- |
| A button's `window.open("popup-landing.html?case=1&popunder=1")` (`&popunder=$popup`) | Closed |
| The same without `&popunder=` (control) | Stays open |
| A `_blank` link to a `&popunder=` address | Closed (the lists' reach, §3) |
| `window.open("about:blank")`, then sent to a `&popunder=` address | Closed |
| `http://127.0.0.1:8000/AdServer/landing.html` from `localhost` (`/AdServer/*$popup,third-party`) | Closed: another party |
| `http://localhost:8000/AdServer/landing.html` (the same rule) | Stays open: same party |
| A tab that opens an unlisted page, which moves to a listed address after it has loaded | Stays open: past the watch (§3) |
| Case 1 with blocking switched off for `localhost` | Stays open |

The server's log is the second check. It should show each closed
pop-up's request arriving, which is the reaction §2 describes.

---

## 8. Open questions, settled by measurement in Brave

- **Does `onCreated` carry `pendingUrl`** for `window.open(url)` and
  `_blank` links? Chrome's reference warns "the tab's URL … may not be set
  at the time this event is fired". If it's missing, the watch's first
  update has to catch it.
- **Does `onUpdated` report the address** of a tab sent on from
  `about:blank`?
- **Can `tabs.remove()` close a tab** during its own `onCreated`?
- **How long is a pop-up on screen,** with the worker awake and asleep?
- **Does the badge increment** show, and reset on navigation?
- **Session restore:** does Brave fire `onCreated` with an `openerTabId`
  for restored tabs? If it does, a listed tab left open would be closed on
  restart, and a guard is needed before this ships.
- **Pop-up windows:** `window.open(url, "", "popup")` opens a separate
  window. Does it get an `openerTabId`?
- **Real pages:** a streaming site the empty-pattern rule names. Pirate
  Bay's pop-under is already stopped by the network rules (0005's
  check), so it doesn't exercise this.

---

**Measured in Brave, 2026-10-19 and 2026-10-20** (`docs/phases.md` has the
full record):
- **`pendingUrl`:** `onCreated` carried no address for a button's
  `window.open()`, a `_blank` link or a blank tab. The first `onUpdated`
  brought it 32–42 ms later, so the watch, not the creation check, closes
  the tab.
- **Closing:** the tab was closed 88–129 ms after it was created, and
  67 ms after a blank tab's address arrived.
- **On screen:**
  - with the worker awake, most closed tabs went before their page's
    script ran;
  - after a minute idle, one loaded at 149 ms and went at 287 ms;
  - one run after a browser restart was much slower: 1.7–4.7 s, and
    10.2 s for its first tab. It wasn't explained, and the timing run
    didn't reproduce it.
- **Pop-up windows** have an opener and are closed.
- **Session restore:** a listed tab that was open at restart was restored
  and not closed, so no guard is needed.
- **Badge:** the increment shows. Whether it resets on navigation wasn't
  checked.

---

## 9. Fallbacks, recorded but not built

- **B, opening address only:** match `pendingUrl` at creation and don't
  watch. One address per new tab, and no updates. It misses pop-ups that
  start blank or arrive without `pendingUrl` (§8).
- **C, don't build:** pop-ups stay as now. The network rules already stop
  the scripts they name, and Phase 9 reports a tab that opens after a
  press.

---

## 10. Still out of scope

- **Stopping the pop-up before it opens.** That needs a wrapper around
  `window.open` in the page's own world, which is a scriptlet (0005 §6).
  The page could read the list and get around the wrapper.
- **Tab-unders.** The page opens itself in a new tab and sends the
  original tab to the ad. The new tab isn't the ad, so `$popup` can't name
  it.
- **`$document` rules,** and more lists, as 0005 §6.

---

## Build notes, 2026-10-19

- **The new-tab finding's third reason** said "This shows only the
  timing, not what opened the tab. WebSentinel doesn't see the new tab's
  address." The second sentence stopped being true once the worker reads
  pop-up addresses. It was removed, and nothing replaces it: the finding
  still doesn't use the address. That changes decision 0008 §3's wording
  for this reason.
- **The fixture has a ninth case,** a press on plain text that opens a
  listed address from a document `mousedown` handler, the Pirate Bay
  pattern. A button or a `_blank` link gives no new-tab finding, so §5's
  sentence needed a case that does.
- **The relay message names the new tab's id**
  (`{ type: "tab-opened-from-here", tab }`), so a later closure can mark
  the right logged entry. The observer doesn't report the id.

---

## Sources

- **Chrome for Developers**, read 2026-10-19:
  - **`chrome.tabs`:** `openerTabId`, `pendingUrl`, `url`, the host
    permission sentence, the `onCreated` note, `onUpdated`'s
    `changeInfo.url` and `remove`.
  - **`chrome.declarativeNetRequest`:** `ResourceType`, `urlFilter`,
    `isUrlFilterCaseSensitive`, `DomainType`, `requestDomains`,
    `initiatorDomains` and `TabActionCountUpdate`.
  - **`chrome.webNavigation`:** `onCreatedNavigationTarget`.

  The fetch tool returns summaries, so each quote above is from one read.
- **Adblock Plus**, "How to write filters", read 2026-10-19: the `popup`
  row and its note.
- **The curriculum:**
  - Lesson 10.14.1 §6 ("New Tabs");
  - Lesson 10.15.1 §6 ("Tradeoffs"), for the MDN quote;
  - Lesson 10.15.2 §3 ("What Cannot Be Intercepted Perfectly") and §5
    ("What a Manifest Change Would Cost").
- **Counts:** `tools/filter-lists/sources/easylist.txt`, version
  `202610131011`.
