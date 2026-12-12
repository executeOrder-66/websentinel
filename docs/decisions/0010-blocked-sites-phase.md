# WebSentinel — Blocked Sites Phase (the user-managed Destination Blocking Ruleset)

**Date:** 2026-10-20
**Status:** Accepted 2026-10-20 by the maintainer ("approved"), with all
four recommendations: the warning page, one setting instead of modes,
"Stop blocking" removing the site, and frames blocked.
**Amends:**
- Decision 0001 §1: the user-managed Destination Blocking Ruleset, "still
  deferred" since decision 0005.
- Decision 0002's deferred list, which keeps it out of this build pass.

Decision 0001 §2 already accepted the core of it: "Block only destinations
the **user has explicitly added**." This record says how.

It rests on Lessons 10.15.1–10.15.3, read 2026-10-20:
- **Lesson 10.15.3 ("Warning Experience")** built this feature for the
  course's own codebase and measured it in Chromium 141;
- **Lesson 10.15.2** measured what Manifest V3 allows;
- **Lesson 10.15.1** defined protection modes.

The lessons are authoritative for what they measured. Where WebSentinel
already differs, or where this record recommends a simpler design, §3 says
so and why. Nothing here has been measured in Brave yet.

---

## 1. What it is

A list of sites the person adds by hand: hostnames such as `example.com`,
each covering its subdomains.
- **In the top frame,** opening a listed site is stopped by the browser
  before the request leaves. The tab shows WebSentinel's warning page
  instead, which says why and offers a way back.
- **As a frame inside another site,** a listed site is blocked outright.
- **The list is the only evidence.** WebSentinel never adds a site itself,
  and nothing is looked up anywhere.

---

## 2. What the lessons measured, which this rests on

- **It prevents, unlike pop-up closing.** A `redirect` rule sends the
  navigation to the warning page before it leaves. In Lesson 10.15.3 §5
  (scenario L3) the server got no request for the blocked page. So the
  warning page can say the site wasn't loaded. The fixture's server log
  rechecks that in Brave.
- **What the redirect needs:**
  - **Host permissions.** WebSentinel already holds
    `host_permissions: ["<all_urls>"]` and `declarativeNetRequest`. Lesson
    10.15.2 §4 measured the redirect working with exactly that pair, and
    being ignored without host permissions.
  - **A `web_accessible_resources` entry for the warning page, with
    `matches: ["<all_urls>"]`.** With narrower matches, a click from a page
    the entry doesn't cover went to Chrome's error page instead (Lesson
    10.15.3 §3). `use_dynamic_url` dropped the fragment that carries the
    address, so the entry is static.
- **What the entry costs.** Any site can tell WebSentinel is installed, and
  any site can put the warning page in a frame (Lesson 10.15.3 §3,
  measured). The frame defence handles the second; the first is the price
  of the warning page.
- **Match by `requestDomains`, not `urlFilter`.** A trailing dot
  (`example.com.`) got past `urlFilter` and not `requestDomains` (Lesson
  10.15.2 §6).
- **How the address reaches the page.** A `regexSubstitution` puts the
  whole requested address in the warning page's fragment. It can hold a
  username and password, so the page never shows it whole and nothing
  stores it (Lesson 10.15.3 §3).
- **Frame defence.**
  - The page renders nothing clickable when it isn't the top frame.
  - The worker answers only the page's top frame, checked by protocol,
    host and path, not `.origin`.
  - Without both, a framing page's decoy click trusted a site (Lesson
    10.15.3 §5, scenario C).
- **"Open it once" needs no timer.** One `allow` rule matches navigations
  started by WebSentinel itself (`initiatorDomains: [the extension's id]`).
  The only such navigation is the warning page's own `location.replace()`.
  The next navigation to the site is stopped again (Lesson 10.15.3 §7).
- **"Go back"** is `chrome.tabs.goBack()`, or a new tab page when there's
  nowhere to go back to (Lesson 10.15.3 §6).
- **Rules are rewritten at every browser start.** After an unclean exit,
  Chromium listed saved dynamic rules but didn't apply them until they were
  written again. Between the start and the rewrite there's a gap (at 0 s,
  3 of 5 navigations got through; at 2.5 s, none) that WebSentinel can't
  close (Lesson 10.15.3 §10).
- **Where the list lives.** In `chrome.storage.local`, locked to extension
  pages and the worker with `setAccessLevel({ accessLevel:
  "TRUSTED_CONTEXTS" })` at install and at every start (Lesson 10.15.1
  §7). No WebSentinel content script uses `storage.local` today (checked
  2026-10-20), so the lock breaks nothing.
- **List edits are serialised with Web Locks.** The settings page and the
  worker can both edit it. Without the lock, 20 adds from each side kept 1
  or 2 of 40; with it, 40 of 40 (Lesson 10.15.3 §8).

---

## 3. Where this differs from Lesson 10.15.3, and why

| Lesson 10.15.3 | This record recommends | Why |
| --- | --- | --- |
| Three modes: Monitor (default), Warn, Protect | **No modes.** Adding a site is the opt-in. One setting for what a listed site does: **show a warning** (default) or **stop it** (Go back only) | The lesson's own §12: "Monitor mode does nothing for this rule." Lesson 10.15.1 §5 flagged that "Protection Mode" over-claims. Two choices say what happens without naming a level of protection |
| A second list, "Trusted domains": exceptions to the blocked list | **"Stop blocking this site"** removes it from the list | One list is easier to read. The exceptions list mainly serves "block `example.com` except `docs.example.com`", which can come later if it's wanted |
| Top frame only; a frame of a listed site loads (measured "Not stopped") | Also **block a listed site in a frame inside another site**: a plain `block` for `sub_frame`, `excludedInitiatorDomains` the site itself | Embedding is another way of opening it. The warning page can't be shown there (it would be framed), so the frame shows Chrome's own error. A page "opened once" can still frame itself |
| A labels-only log of the person's choices | **Left out** | The lesson says no component reads it. A log with no reader is data kept for nothing (hard boundary #3) |
| One redirect rule per site (ids 100–149) | **Three rules in all,** each with every listed site in one `requestDomains`: redirect, frame block, open once | Fewer rules to keep in step. The lesson's 50-site cap is kept |
| Its own settings page (`options_ui`) | The same, opened from a new popup line: "Blocked sites: N. Manage" | The popup is already full, and a settings page gives later settings a home |

**Priorities against WebSentinel's existing rules.**
- **Redirect and frame block at 200.** That's above the per-site switch's
  `allowAllRequests` (100) and the lists' rules (1). So a listed site stays
  blocked on a site where ad blocking is switched off. The switch is about
  the filter lists, and the person's own list is separate.
- **"Open once" at 300.**
- **Ids:** the new rules take a reserved range. The switch allocates "one
  above the highest id", so it changes to allocate below that range.

**Not changed from the lesson:**
- what a hostname is: trimmed, lowercased, one trailing dot removed,
  international names in their `xn--` form;
- what's refused: schemes, paths, ports, credentials, wildcards, IP
  addresses and single labels;
- the frame defence, "open once", "go back", the forced rewrite, the
  storage lock and the Web Lock.

**No Public Suffix List**, as in the lesson. Adding `co.uk` blocks every
`.co.uk` site. A single label such as `com` is refused, but nothing can
tell that `co.uk` is a suffix. Flagged; the person's own entry decides.
(Corrected before the build: the draft said the page would use
`top-level-domains.js` to refuse top-level domains. Single labels are
refused anyway, and requiring a real top-level domain would also refuse
names such as the fixture's `blocked.localhost`.)

---

## 4. What the warning page says

Fixed sentences chosen by a state, in decision 0008's plain style. A test
fails if any of them uses a banned word ("malicious", "dangerous",
"unsafe", "phishing", "scam", "trying" and the like) or names a host. The
only text from outside is the site's hostname, protocol and any
non-default port, set with `textContent`. The path is never shown. For a
query, fragment or username/password, a fixed note says one was there and
isn't shown.

| State | Heading | Says | Buttons |
| --- | --- | --- | --- |
| Listed, warning | "This site is on your blocked list" | "You added it to WebSentinel's blocked sites, so the browser didn't open it." | **Go back**; **Open it once** ("Opens this page this one time. It's stopped again next time."); **Stop blocking this site** ("Removes it from your blocked list. You can add it again in settings.") |
| Listed, stop it | the same | the same, and "Your settings say to stop blocked sites without asking. To open it, remove it from the list in settings." | **Go back** |
| Not on the list | "This site isn't on your blocked list" | "WebSentinel isn't blocking it. If you've just removed it, go back and open it again." | **Go back** |
| No usable address | "This page was opened without a site to show" | "WebSentinel shows this page only for a site it blocked." | **Go back** |
| Inside another page | "This page doesn't work inside another page" | "Open it in its own tab to use it." | none |

**Behaviour that matches the lesson:**
- "Go back" has the focus.
- A click the page makes for itself (`isTrusted` false) is ignored.
- "Open it once" and "Stop blocking" end with `location.replace()`, so Back
  from the site doesn't return to the warning.
- "Stop blocking" first waits until the rules have changed.

Every page also has an "Open settings" link.

---

## 5. Hard boundaries, data and permissions

1. **No secrets.** A username, password, query or fragment in a blocked
   address is never shown or kept. Nothing reads fields.
2. **Local-first.** Nothing is sent anywhere. The list is checked by the
   browser's own rules.
3. **Minimum data:**
   - **Kept:** the list and the one setting, in `storage.local` (locked
     as above, never synced, never copied into a finding, report or log).
     It's what the person typed, and nothing else.
   - **Read, never kept:** the worker reads a blocked address only from
     the warning page's own address, to decide which state to show.
   - **One side effect, to measure:** the blocked address sits in the
     warning page's fragment, so it may appear in the browser's history,
     as part of the warning page's entry (Lesson 10.15.3 §3). Brave check.
4. **Calibrated claims.** "On your blocked list", "the browser didn't open
   it": what the person set up and what the browser did. Never why, and
   never "unsafe". "Didn't open it" is the one prevention claim, and the
   fixture's server log rechecks it.

**Amended 2026-12-12 (decision 0053, flag F35).**
- **Item 1's "kept" held for WebSentinel's own storage only.** The
  redirect put the whole address in the warning page's fragment, and the
  browser keeps that page's address in its history: a user name and
  password included. Measured in headed Brave and Chrome.
- **The change:** a second redirect rule now leaves the user name and
  password out, and the warning page says it did.
- **The query and fragment** are in the browser's own history row for the
  blocked address, whatever WebSentinel does.

**Permissions: none added.** `declarativeNetRequest` and `<all_urls>` host
access are already held. Two manifest keys are added, and each gets a row
in `docs/architecture.md`'s ledger:
- **`web_accessible_resources`:** the warning page, for every site. Its
  footprint is §2's.
- **`options_ui`:** the settings page.

Neither adds an install warning in Chrome's computation (Lesson 10.15.3
§3).

---

## 6. Testing

**Unit tests (Node):**
- **Hostname normalisation:** the lesson's table and more, including
  top-level-domain-only entries.
- **Rules:**
  - the rule builder for each setting and for an empty list;
  - priorities against the switch's and the lists' rules;
  - the id range, and the switch allocating below it;
  - the forced rewrite at start, and the storage lock.
- **Worker:** the sender check (another extension's page, a frame, a
  content script).
- **The page:** each warning state, the framed state, and the wording
  check.
- **Settings page,** in a `vm` sandbox: add, refuse, remove, the
  setting, and refresh after another context's change.
- **Web Locks:** serialised edits, with a fake `navigator.locks`.

Mutation checks on each guard, as for every phase.

**The fixture** is `tests/fixtures/blocked-sites-page.html` with its
`blocked-sites-cases.js`. It uses `*.localhost` names on the fixture
server, which Chromium resolves to this computer (Lesson 10.15.3 §2), with
`blocked.localhost` added to the list:

| Case | Expected |
| --- | --- |
| A link to `blocked.localhost`, a typed address, `BLOCKED.localhost`, a trailing dot, `sub.blocked.localhost` | The warning page; no request in the server log |
| `notblocked.localhost` | Loads |
| A `_blank` link, and a script's `location.href` | The warning page (in the new tab for the first) |
| A frame of `blocked.localhost` inside the fixture | Blocked, no request. (Corrected 2026-10-24: Chromium removes the frame rather than showing its error; §7's measurements) |
| Open it once | The site loads (one request). A link on it to the same site is warned again. Back goes to the page before the warning |
| Stop blocking | The site loads, and the list no longer has it |
| Go back | The fixture. From a `_blank` tab, a new tab page |
| "Stop it" setting | Go back only |
| The warning page framed by a page (the extension id is given in the fixture's address) | The framed state, no buttons |
| The warning page opened directly with no address, `javascript:`, or an unlisted site | The matching state, Go back only |
| Ad blocking switched off for `localhost` | `blocked.localhost` is still warned |
| After a browser restart | Still warned |

---

## 7. Open questions, settled by measurement in Brave

- **`*.localhost`:** does it reach the fixture server from Brave?
- **"Open it once":** does `initiatorDomains: [extension id]` match the
  warning page's own navigation in Brave? It was measured in Chromium only.
- **History:** does Brave's history record the warning page's address,
  fragment included?
- **Badge:** does the toolbar badge count redirects? The popup's request
  summary counts only the bundled lists, so it won't.
- **Restart:** are the rules applied after a normal restart, before and
  after the forced rewrite?
- **Updating:** does reloading the unpacked extension with the new manifest
  keys ask for anything?

**Measured in Brave, 2026-10-23 and 2026-10-24** (`docs/phases.md` has the
full record):
- **`*.localhost`** reaches the fixture server.
- **Open it once** works: the warning page's navigation was allowed, with
  one request, and the site's own next link was warned again.
- **No request left** for any warned case or for the frame, by the
  server's log, once each address was fresh so the cache couldn't answer.
- **A blocked frame** is removed from the page (Chromium collapses frames
  and images a rule blocks), not shown with an error.
- **History** keeps one "WebSentinel: blocked site" entry per warning.
  Whether it keeps the fragment wasn't checked.
- **Badge:** it goes up with each redirect, so after a redirect it counts
  more than the popup's summary does.
- **Restart:** the rules applied after quitting and reopening Brave. The
  check didn't separate before and after the forced rewrite.
- **Updating:** reloading asked for nothing.

---

## 8. Fallbacks, recorded but not built

- **B, a plain block:** no warning page and no `web_accessible_resources`
  footprint. Chrome shows its own "blocked" error page. The only undo is
  the settings page, and the browser's Back button works.
- **C, don't build:** the list stays deferred.

---

## 9. Still out of scope

- **Blocking from WebSentinel's own findings.** Decision 0001 §1's "each
  rule traceable to a finding" and §2's "block-on-confirm" stay out:
  Lesson 10.15.1 §6 found no navigation evidence that qualifies a rule.
  "Add this site to my blocked list" from a finding in the report could
  come later. The person would still be the one adding it.
- **A "Block this site" button in the popup.** A small later addition.
- **Requests other than pages and frames** (scripts, images). Those are
  the filter lists' job.
- **Paths, ports and wildcards, and the exceptions list** (§3).
- **The decision log and a dashboard** (Lesson 10.16).

---

## Amendment, 2026-10-24: "Block this site" in the popup

**Status:** Accepted 2026-10-24 by the maintainer ("approve"), as
recommended.

§9 left this out as "a small later addition". The maintainer asked for it
on 2026-10-24. A button in the popup's "Blocked sites" section adds the
current page's site to the list, the way the settings page would.

**Recommended:**
1. **The site is the page's hostname, exactly as the blocking panel shows
   it** (`www.example.com`). The list then covers that host and its
   subdomains, as every entry does. Cutting it to `example.com` needs the
   public-suffix knowledge WebSentinel doesn't have, and would block more
   than the person is looking at. The settings page can change it.
2. **The page stays as it is.** Reloading it to show the warning page could
   lose what the person typed. The line says what changed: "Blocked
   www.example.com. Opening it again, from a link on this page too, shows
   WebSentinel's warning page first."
3. **Undo, not a confirmation.** The same line offers Undo, which removes
   the entry, until the popup closes. A mis-click costs one press, and an
   intended block doesn't need two.
4. **When it isn't offered,** the line says why, and Manage still works
   (since decision 0051, 2026-12-09, the popup's one Settings button
   beside "Open dashboard" has taken Manage's place, and the private-window
   line says "Settings can add one."):
   - in a private window, as with the blocking switch. An entry would keep
     the private site's name in storage. The person can still add it on
     the settings page;
   - on a page with no site name the list accepts (`chrome://` pages,
     files, `localhost`, numeric addresses): "This page's address can't be
     added to the list.";
   - when it's already listed (after "Open it once"): "This site is on your
     list.";
   - when the list is full: the settings page's sentence.

**Alternatives, not recommended:**
- **Reload the page at once** to show the warning page. It gives clearer
  feedback, at the cost of the page's state.
- **Confirm before adding.** Undo covers the mistake with less friction.
- **Offer the shorter domain.** See 1.

**What it changes:**
- **No permission is added.** The popup already gets the page's hostname
  for the blocking switch, through the worker's `blocking-state` reply, and
  extension pages can write `storage.local` (§5).
- **The worker's rules follow the list** as they do for the settings page
  (`storage.onChanged`). Nothing new runs in the worker.
- **The popup writes the list under the same Web Lock** (`addBlockedSite()`
  and `removeBlockedSite()`).

**Testing:**
- popup tests for each state;
- Undo;
- the Web Lock;
- a mutation check on each guard.

**Brave check:** block `notblocked.localhost` from its own landing page;
follow the landing page's link, which should show the warning page; then
Undo, and the same link should load.

**Build notes, 2026-10-24:**
- **The page's site comes from the blocking panel's first reply.**
  `blockingPanelShown` now resolves to the worker's `blocking-state`
  reply, and `popup/blocked-sites-line.js` reads it. So opening the popup
  still asks the worker once, and `getMatchedRules()`, which that reply
  counts with, isn't called twice.
- **"Already listed" covers parent entries:** with `example.com` listed,
  the popup on `www.example.com` says "This site is on your list."
  (`findListedSite()`, as the warning page uses).
- **A fifth reason:** when the worker gives no site (a `chrome://` page,
  no content script, an error), the line says "WebSentinel can't tell
  which site this page is on." "This page's address can't be added to the
  list." is kept for a site name the list refuses (`localhost`, numeric
  addresses).
- **Undo lasts until the popup closes,** as drafted. So the Brave check
  presses Undo in the same popup, then blocks again before following the
  link.
- **Tests:** the popup line's states, Block, Undo, the Web Lock and a
  failed save. Mutation checks: 8 of 8 caught.

**Measured in Brave, 2026-10-26** (`docs/phases.md`, "Brave check —
housekeeping"): the button offered `notblocked.localhost` on its landing
page, added it with the page left as it was, and the landing page's next
link showed the warning page. On `localhost` it said the address can't be
added.

---

## Build notes, 2026-10-20

- **The pages are ES modules.** The warning page, the settings page and
  the popup's new line share `blocking/blocked-sites.js` with the worker.
  So they load with `<script type="module">`, where the popup's older
  scripts are classic files shared with content scripts.
- **A trailing dot.** WebSentinel's own matcher (pop-up closing, decision
  0009) didn't match `ads.example.` against a listed domain, where
  Chrome's `requestDomains` does (Lesson 10.15.2 §6). It now drops one
  trailing dot from the hosts. `urlFilter` still sees the address as
  written, as in Chrome.
- **Frames that listed sites start themselves** are excluded from the
  frame block by `excludedInitiatorDomains`, listing every blocked site.
  So one blocked site opened once can frame another blocked site.
  Accepted as an edge case.

---

## Sources

- **The curriculum:**
  - Lesson 10.15.1 §2 ("A Mode Is a Ceiling"), §4 ("Warn Mode"), §5
    ("Protection Mode") and §7 ("Where the Setting Lives and Who Can
    Change It");
  - Lesson 10.15.2 §4 ("Declarative Approaches"), §6 ("What a Page Can Do
    to a Declarative Rule") and §7 ("Realistic Protection Design");
  - Lesson 10.15.3 §2 to §12, from "The Lab" to "Limitations".

  The measurements cited are the lessons' own, in Chromium 141 headless.
  None has been repeated in Brave yet.
- **Decisions** 0001 §1 and §2, 0002, 0005 (the per-site switch) and 0008
  (wording).
- **Code checked 2026-10-20:** no content script uses `storage.local`, and
  the switch's `nextRuleId()` allocates one above the highest dynamic rule
  id.
