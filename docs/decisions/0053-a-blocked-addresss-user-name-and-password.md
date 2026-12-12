# WebSentinel — A Blocked Address's User Name and Password (F35)

**Date:** 2026-12-12
**Status:** Accepted 2026-12-12 ("approve", taken as A for all three
choices, §6). Built and measured the same day (Build notes, below).
Brave-checked by the maintainer the same day: as predicted.
**F35 is resolved.**

**What's open.** Flag F35. The Build Track measured it on 2026-11-05 (its
flag 86), in headless Brave, and the maintainer raised it here on
2026-12-04.
- **The redirect:** for a blocked site, WebSentinel's rule sends the tab to
  the warning page with the whole requested address in the page's own
  address, after `#` (`regexSubstitution` `#\0`,
  `blocking/blocked-sites.js`).
- **The leak:** an address can hold a user name and password
  (`http://user:pass@site/`). The browser strips them from its own history
  rows, but not from the warning page's address, so the browser's history
  keeps them.

**Why it needs a decision:**
- **Hard boundary 1:** WebSentinel never collects or stores passwords.
  Its own code stores none, but its redirect makes the browser write one to
  disk.
- **Hard boundary 4:** the warning page tells the person "The address had
  a username or password. They aren't shown or kept." The browser keeps
  them, because of our redirect.
- **It changes extension files:** the rules, and the warning page.

**The lesson.** The redirect follows Lesson 10.15.3 §3 ("What the Redirect
Needs From the Manifest"):
- **What it measured:** credentials "arrive unchanged" in the fragment, and
  the fragment "is in the tab's history entry".
- **What it concluded:** "nothing stores it".
- **The note:** §5 ("Warning Information") gives the "not shown or kept"
  note we inherited.

The lesson's claim is contradicted by the measurement in §2, not by
official documentation: the extension's code stores nothing, but the
browser does. Decision 0010 §5 expected the address "may appear in the
browser's history" and left it to a Brave check. That check (§7) found one
history entry per warning and didn't look inside it.

---

## 1. What happens now

- **The rules** (`buildBlockedSiteRules()`):
  - 900001, a redirect for top-frame navigations to a listed site,
    `regexFilter: "^https?://.*"`, to `warning.html#\0`;
  - 900002, a block for a listed site in another site's frame;
  - 900003, "Open it once", an allow for navigations the extension itself
    starts.
- **The warning page** (`warning/warning.js`):
  - reads the address from its own fragment;
  - shows the site, the protocol and a non-default port;
  - adds a fixed note for a query, a fragment, or a user name or password
    (`describeBlockedAddress()`, `warning-view.js`).
- **"Open it once" and "Stop blocking"** end with
  `location.replace(address)`, the whole address from the fragment.
- **The worker** reads the address from the warning page's own address
  (`warningSender()`), to decide which state to show. It matches the page
  by protocol, host and path, so a query on the page's address doesn't
  change that.

---

## 2. What was read and measured, 2026-12-12

### 2.1 Read

- **Chrome for Developers, `chrome.declarativeNetRequest`** (the page gives
  no date):
  - `regexSubstitution`: "Within `regexSubstitution`, backslash-escaped
    digits (\1 to \9) can be used to insert the corresponding capture
    groups." and "\0 refers to the entire matching text."
  - `regexFilter`: "Regular expression to match against the network request
    url. This follows the RE2 syntax".
  - **Choosing a rule:** the highest priority wins; at equal priority, rules
    are ordered by action (allow, then block, then upgradeScheme, then
    redirect). "Browser vendors have agreed not to standardize the order in
    which rules with the same action and priority run." So two redirect
    rules need different priorities.
  - **Limits:** at most 1,000 regular-expression rules among the dynamic
    rules. WebSentinel's use one now (900001); the bundled lists have none.
    The candidate makes two.
  - **User names and passwords:** the page doesn't say whether the URL a
    rule matches includes them. The measurement shows it does.
- **Lesson 10.15.3 §3 and §5**, as quoted above.
- **Decision 0010 §5 and §7**, as quoted above.

### 2.2 Measured

**Set-up:**
- **Browsers:** headed Brave 156.1.98.62 (Chromium 156.0.8078.74) and
  headed Chrome 158.0.8127.108, each with a throwaway profile.
- **Extensions:** two copies of `main` (`8da6f8b`), loaded unpacked:
  - "as committed";
  - "candidate", the same plus one rule: priority 201,
    `regexFilter: "^(https?://)[^/?#]*@(.*)$"`, to
    `warning.html?credentials#\1\2`.
- **The list:** `blocked-f35.localhost`, set through the worker's storage.
- **The cases,** each with its own marker strings in the user name,
  password, path, query and fragment:
  - a typed blocked address;
  - a clicked link to a blocked address, on a page of my own server;
  - a typed control, on a site not on the list, served by my own server on
    this computer.
- **Afterwards:** the browser was closed the normal way, then its History
  database was read, and every profile file searched for the markers.
- **Predictions** were hashed before the first run: `bb2a46958e5d922a`.

**Results,** one run per browser and copy:

| | As committed | Candidate |
| --- | --- | --- |
| Where the blocked tab ended | `warning.html#http://user:pass@blocked…/path?query#frag` | `warning.html?credentials#http://blocked…/path?query#frag` |
| History, the warning page's row | holds the user name and password | doesn't |
| History, the browser's own row for the blocked address | user name and password stripped; path, query and fragment kept | the same |
| History, the control's row | stripped; query and fragment kept | the same |
| History file holds a blocked user name or password | yes | **no** |
| Session files (`Sessions/`) hold a user name and password | all three cases, the control too | the same |
| Requests that reached the blocked site | none | none |

Brave and Chrome gave the same result in every cell. All nine predictions
held. `isRegexSupported()` accepted the candidate's pattern in both.

**What it shows:**
- **WebSentinel's redirect is the only way** a blocked address's user name
  and password reach History. The browser's own rows strip them.
- **The candidate rule removes them,** for a typed address and a clicked
  link, in both browsers.
- **The query and fragment are in History anyway,** in the browser's own
  row for the blocked address. WebSentinel's copy repeats them.
- **The session files are the browser's own:** they keep the user name and
  password of any address, blocked or not, with or without WebSentinel.

**Not measured:**
- **Synced history.** With the browser's sync on, history rows may leave
  this computer. That wasn't tried.
- **The address bar** of the warning tab. The tab's address held the user
  name and password (`location.href`), but what the address bar showed
  wasn't captured.
- **"Open it once" with the candidate.** The scratch copy changed only the
  rules (§5 measures the built page).

---

## 3. The change

### 3.1 The user name and password (6a)

**A (recommended): leave them out, and say so.**
- **A second redirect rule,** 900004, at priority 201, above the general
  rule and below "Open it once" (300):
  - `regexFilter: "^(https?://)[^/?#]*@(.*)$"`;
  - to `warning.html?credentials#\1\2`.
  - `[^/?#]*@` can only match the part before the path, where a user name
    and password sit. In a parsed address, a raw `/`, `?` or `#` ends that
    part, and a second `@` in it is written `%40`
    (`http://a@b:c@blocked.example/` becomes
    `http://a%40b:c@blocked.example/`). Checked in Node's URL parser, which
    follows the URL Standard; §5 checks Chromium's.
- **The general rule** (900001) stays as it is, for every other address.
- **The warning page** shows the credentials note when its own address has
  `?credentials`, and only the address after `#` otherwise. The note
  becomes:
  - now: "The address had a username or password. They aren't shown or
    kept.";
  - new: "The address had a username or password. WebSentinel left them
    out, so this page doesn't show them and opening the site won't send
    them."
  - It says only what WebSentinel did. It doesn't claim the browser kept
    nothing, since its session files do (§2.2).
- **"Open it once" and "Stop blocking"** open the address without them. A
  site that needs them will ask, or refuse.
- **Cost:** one more rule and its tests.

**B: leave them out, without the note.** One rule instead of two:
`regexFilter: "^(https?://)(?:[^/?#]*@)?(.*)$"`, to `warning.html#\1\2`.
Simpler, but the page can no longer say the address had them. That note
can help: `http://bank.example@other.example/` reads as one site and goes
to another.

**C: no change,** F35 closed as an accepted limit. Not recommended: it
leaves a password on disk because of WebSentinel, and a sentence that says
otherwise.

### 3.2 The query and fragment (6b)

**A (recommended): keep them.**
- **The browser keeps them anyway:** in its own history row for the
  blocked address (§2.2), so leaving them out gains nothing there.
- **"Open it once" needs them** to open the page that was asked for.
- **The page never shows them** (decision 0010 §4).

**B: leave them out** too, carrying only the scheme, host, port and path.
"Open it once" would then open the page without its query or fragment,
which may not be the page that was asked for.

### 3.3 Rows already in history (6c)

WebSentinel can't remove rows the browser already wrote. That would need
the `history` permission, whose warning is "Read and change your browsing
history", for a one-off clean-up (hard boundary 3).

**A (recommended): say so in the next release's notes,** how to find and
delete them. Search the browser's history for "WebSentinel: blocked site"
and delete the entries that are no longer wanted. *Changed after the
Brave check:* search for `warning.html`, since an entry's title can change
(see the end).

**B: nothing.**

---

## 4. Hard boundaries

1. **Secrets:** the change takes WebSentinel's copy of a blocked address's
   user name and password out of the browser's history. Nothing reads a
   field.
2. **Local-first:** nothing is sent.
3. **Permissions:** none added. One dynamic rule more, the second with a
   regular expression (§2.1's limits).
4. **Claims:** the credentials note says what WebSentinel did, not what the
   browser keeps.

---

## 5. Testing

- **Node:**
  - **The rules** (`tests/blocked-sites.test.js`): four with "warn", three
    with "stop", with 900004's pattern, priority and substitution.
  - **The pattern:** the same regular expression run in Node on a table of
    addresses, the substitution applied:
    - a user name and password; a user name only; a password only;
    - an `@` in the path, query or fragment, and none before the host;
    - percent-encoded `/` and `@` in a password.
  - **The worker** (`tests/service-worker.test.js`): the installed rules,
    and a warning page with `?credentials` answered as without it.
  - **The warning page** (`tests/warning-page.test.js`):
    - with `?credentials`, the new note;
    - without it, none;
    - "Open it once" opens the address as given, with no user name or
      password;
    - the old note's words are gone.
  - **The wording** (`ALL_WARNING_SENTENCES`), against the banned words.
  - **Mutation checks:**
    - the rule taken out;
    - its priority set equal to the general rule's;
    - the page ignoring `?credentials`.
- **The check page** (`tests/fixtures/blocked-sites-page.html`, its cases
  and test): a link with a user name and password to the blocked site.
- **Headed, predictions hashed first,** in Brave and Chrome:
  - §2.2's run again with the built extension;
  - "Open it once" on a credentials address: the page opens, and the
    server's log shows no `Authorization` header.
- **The maintainer's check, in Brave:** the check page's new case.
  - The warning page shows the new note.
  - The warning tab's address shows no user name or password.
  - The browser's history page lists the entry without them.
  - "Open it once" opens the page.

---

## 6. The maintainer's choices

- **6a, the user name and password:**
  - **A (recommended):** leave them out with a second rule, and keep the
    note, reworded;
  - **B:** leave them out with one rule, and drop the note;
  - **C:** no change, an accepted limit.
- **6b, the query and fragment:**
  - **A (recommended):** keep them;
  - **B:** leave them out too.
- **6c, rows already in history:**
  - **A (recommended):** how to delete them, in the next release's notes;
  - **B:** nothing.

---

## 7. Not in it

- **The browser's session files,** which keep any address's user name and
  password, blocked or not (§2.2). WebSentinel can't change them.
- **Removing rows from history,** which needs the `history` permission
  (§3.3).
- **The frame rule** (900002): it blocks, and puts nothing in an address.
- **Other browsers** than Chrome and Brave (decision 0002).

---

## Sources

Read 2026-12-12.

- Chrome for Developers, "chrome.declarativeNetRequest"
  (developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest):
  `regexSubstitution`, `regexFilter`, rule evaluation, `isRegexSupported`,
  and the rule limits.
- Lesson 10.15.3 §3 ("What the Redirect Needs From the Manifest") and §5
  ("Warning Information"), from `curriculum/`.
- Decision 0010 §4, §5 and §7.
- Flag F35 in `docs/integration-review.md`: the Build Track's headless
  measurement of 2026-11-05.
- **Measured:** headed Brave 156.1.98.62 and Chrome 158.0.8127.108,
  throwaway profiles, one run per browser and copy (§2.2).

## Build notes, 2026-12-12

Approved as A for all three choices, and built as §3 has it.

- **`blocking/blocked-sites.js`:**
  - **The rule:** 900004 (`BLOCKED_SITE_RULE_IDS.credentials`), at
    `CREDENTIALS_PRIORITY` 201, with `CREDENTIALS_FILTER` and the
    substitution `warning.html?credentials#\1\2`. It's installed with
    either setting, like the general redirect.
  - **`describeBlockedAddress()`** takes `credentialsLeftOut`.
  - **`addressWithoutCredentials()`** is new: the address the two buttons
    open.
- **The warning page:**
  - **`warning.js`** reads `?credentials`, and opens
    `addressWithoutCredentials(address)`. That covers a warning page some
    other page opened with a user name and password in its fragment, so the
    note holds either way.
  - **`warning-view.js`** has the new note.
- **Tests:** 2,026 pass, six of them new:
  - **The rules:** the lists with "warn" and "stop", the priorities, and
    the worker's installed rules.
  - **The pattern:** run on seven addresses, as parsed, with the
    substitution applied.
  - **The two helpers.**
  - **The page:** the note with `?credentials`, none without it, the
    address the buttons open, and no sentence saying "kept".
  - **The check page:** its new case, decided by 900004.
- **Mutation checks,** six, all caught:
  - the rule removed;
  - its priority equal to the general rule's;
  - the page ignoring `?credentials`;
  - the buttons passing the user name and password on;
  - the old note;
  - a pattern that keeps them.
- **The check page** (`tests/fixtures/blocked-sites-page.html`): the case
  "A link with a user name and password" (`fixture-user:fixture-pass@`),
  and a step on the warning page for it.
- **The record:**
  - decision 0010 §5's dated note;
  - `docs/models.md`'s rules table;
  - `docs/lesson-map.md`'s row for Lesson 10.15;
  - F35's entry;
  - CLAUDE.md's item 60;
  - Phase 60 in `docs/phases.md`.
- **6c:** the note on rows already in history goes in the next release's
  notes, when that release is made.

**Measured** in headed Brave 156.1.98.62 and Chrome 158.0.8127.108, with
throwaway profiles, one run per browser. It was §2.2's run with this
branch's extension. Two additions:
- **"Open it once"** was pressed on the typed case.
- **Passwords:** the server asked for one (401) on the control's page and
  on the page "Open it once" opens.

Predictions were hashed first: `fcfeae4164c05774`. All six held, the same
in both browsers:
- **Both blocked cases** ended on
  `warning.html?credentials#http://blocked-f35.localhost:<port>/<path>?<query>#<fragment>`,
  with the new note.
- **History** held no blocked case's user name or password. The warning
  page's rows carried `?credentials`.
- **The control:** a request with no `Authorization`, then one with the
  control's user name and password. So a browser holding them from the
  address does send them when asked, which is what the next check looks
  for.
- **"Open it once":** one request for the page, with no `Authorization`,
  and none after it within 3 seconds. The server had asked for a password,
  and the browser had none to give.
- **The session files** still held all three cases' user names and
  passwords: the browser's own copy (§7).
- **No other request** reached the blocked site.

**Two odd addresses,** typed, in both browsers. Predictions hashed first:
`1cbcdffef55cf2c4`. Both held:
- `http://a@b:c@blocked-f35.localhost:<port>/x` ended on
  `warning.html?credentials#http://blocked-f35.localhost:<port>/x`;
- `http://us%2Fer:p%40ss@blocked-f35.localhost:<port>/y` ended on
  `warning.html?credentials#http://blocked-f35.localhost:<port>/y`.

So Chromium parses them as Node does.

**Still not measured:**
- **The address bar** of the warning tab, by script. The maintainer's check
  looks at it.
- **Synced history.**

## The maintainer's Brave check, 2026-12-12

In Brave, with this branch's extension (its ID,
`hohnmeefmjdcmnmdfehiocppcabkmoeh`, is this branch's `extension` folder).
The check page was served from this branch. From the maintainer's
screenshots and the address they copied:

- **The warning page** for "A link with a user name and password":
  - blocked.localhost, http:, port 8000;
  - the query note, and the new note, word for word.
- **The tab's full address:**
  `chrome-extension://…/warning/warning.html?credentials#http://blocked.localhost:8000/blocked-landing.html?case=credentials&load=…`,
  with no `fixture-user` and no `fixture-pass`.
- **"Open it once"** loaded the landing page, for the case `credentials`,
  with neither in its address.
- **History search:**
  - **`warning.html`** found 4 entries titled "WebSentinel: blocked site",
    a title without "warning.html". So Brave's history search looks at
    addresses.
  - **`fixture-user`** found nothing. So no history entry holds the user
    name.

**Found: an entry's title can change.** After "Open it once", the warning
page's history entry showed the landing page's title, "WebSentinel
blocked-sites fixture: landing page", not "WebSentinel: blocked site". A
later visit to the same address gave it back its own title. Measured once,
in Brave.

So the next release's notes (6c) tell people to search their history for
`warning.html`, which finds the entries by their address, whatever their
title. Brave's search was checked; Chrome's wasn't.

**F35 is resolved.**
