# WebSentinel — Filter-List Blocking Phase

**Date:** 2026-10-13
**Status:** Accepted 2026-10-13 by the maintainer, as written.
**Amends:**

- decision 0001 §1, which allows blocking only as a user-managed
  Destination Blocking Ruleset, "each rule traceable to a WebSentinel
  finding";
- decision 0002, "Scope for this build pass", which defers "Destination
  Blocking Ruleset / DNR rules";
- the 2026-09-30 adblocking decision kept in the claude.ai Project's MVP
  scope decisions (Addendum §D, read in `curriculum/`). It set the scope
  as narrow: "Block only ad-network requests tied to WebSentinel findings,
  plus user-added rules on the same ruleset, with no bundled or fetched
  filter list. General list-based ad blocking (broad) is not planned."
  It added: "Widening later would first need a settled list source."

This record widens all three to **broad, list-based blocking of network
requests**, as the maintainer directed on 2026-10-13, and proposes the list
source that §D asked for. The four hard boundaries in CLAUDE.md are
unchanged; §4 checks each. No lesson covers broad list-based blocking: the
course decided narrow. So this record rests on Chrome's documentation and
on the course's Chapter 10.15 measurements of `declarativeNetRequest`
(Lesson 10.15.2, read 2026-10-12), not on a lesson's design.

---

## 1. Why

- **Observation can't prevent.** Phase 9 reports a tab opened by a
  page-wide handler, but only after it opened. Lesson 10.15.2 §3 ("What
  Cannot Be Intercepted Perfectly") measured that reacting to a navigation
  doesn't stop it: with a warning page swapped in, the destination's
  server still received the request in 28 to 30 runs of 30. What does
  prevent is a rule the browser already holds before the request leaves
  (§4, "Declarative Approaches"). And a script's behaviour can't be
  predicted from outside (`docs/phases.md`, the Pirate Bay diagnostic,
  2026-10-12).
- **Filter lists are that earlier knowledge.** They name ad and tracker
  hosts in advance, which is the one kind of prediction that works in
  practice. The maintainer turned ad blocking off to see the Pirate Bay
  tabs (`docs/phases.md`, 2026-10-12). Whether a list stops them is still
  to measure (§5).
- **The maintainer wants it inside WebSentinel,** with a plain summary in
  the popup of what was blocked.

What stays WebSentinel's own: explanation. The summary says what the lists
blocked and why ("matches an EasyList rule"). It never says "malicious".
Project Context §3 ("ad blockers already exist") is why the summary, not
the blocking, is the part that differs from other blockers.

---

## 2. What gets built

### The lists

**EasyList** (ads) and **EasyPrivacy** (trackers), as published at
https://easylist.to/. They are the base of uBlock Origin Lite's default
rule set (with uBlock's own lists and Peter Lowe's, §6).

- **Licence** (https://easylist.to/pages/licence.html, read 2026-10-13):
  dual-licensed "under the GNU General Public License version 3 of the
  License, or (at your option) any later version and Creative Commons
  Attribution-ShareAlike 3.0 Unported, or (at your option) any later
  version", with "The EasyList authors" credited "as the source of the
  material". Free to use either way; both are share-alike. This build
  takes **CC BY-SA 3.0** (§8).
- **Pinned, not fetched.** One downloaded version of each list is
  converted and committed, its `! Version:` header recorded (both read
  `202610131011` when counted). Updating means running the converter on a
  newer copy and committing the result, by hand. Fetching at run time is
  §6.

**Measured 2026-10-13** on those copies, by line pattern:

| | EasyList | EasyPrivacy |
| --- | --- | --- |
| Network rules (block requests) | 57,090 | 56,278 |
| …of which `\|\|domain^` alone | 47,981 | 43,223 |
| …of which `\|\|domain^$options` | 5,033 | 4,026 |
| …of which regular expressions | 22 | 7 |
| …other patterns | 4,058 | 9,022 |
| …exceptions (`@@`) among them | 756 | 851 |
| Element-hiding rules (not used, §6) | 24,656 | 36 |

### Fitting Chrome's limits

From Chrome's `declarativeNetRequest` reference (read 2026-10-12 and
2026-10-13):

| Limit | Value |
| --- | --- |
| `GUARANTEED_MINIMUM_STATIC_RULES` | 30,000, "across its enabled static rulesets" |
| `MAX_NUMBER_OF_ENABLED_STATIC_RULESETS` | 50 |
| Regular-expression rules | "cannot exceed 1000" per type |
| Rule size | "each rule must be less than 2KB once compiled" |
| `requestDomains` entries | no limit stated; "An empty list is not allowed." |

Line by line, the two lists are about 113,000 network rules, nearly four
times the guarantee. But a domain-only line needs no rule of its own: many
domains can share one rule's `requestDomains`. Whether the 2KB size limit
caps how many domains fit in one rule is not documented, so the converter
measures it.

- **If it does cap them:** roughly a hundred domains per rule, which would
  be about 900 rules for the ~91,000 domain lines (an estimate).
- **Either way:** those, plus the ~22,000 other lines, fit under 30,000.
  The converter checks the total and fails if it doesn't.

### The converter

`tools/filter-lists/convert.js`: a Node script with no dependencies, run
by hand, outside `extension/`. It reads a list and writes:

- `extension/blocking/rules/easylist.json` and `easyprivacy.json`, one
  static ruleset each;
- `extension/blocking/conversion-report.json`: for each list, how many
  lines became rules, how many were skipped, and why, by reason.

It converts only what Chrome's rule format can express exactly:

- `||domain^` grouped into `requestDomains`;
- `$third-party` / `$~third-party` to `domainType`;
- resource-type options (`$script`, `$image` and the rest) to
  `resourceTypes`;
- `$domain=` to `initiatorDomains` / `excludedInitiatorDomains`;
- `@@` to `allow` rules;
- simple patterns to `urlFilter`;
- regular expressions to `regexFilter`, up to the 1,000 limit.

Anything else (`$csp`, `$redirect`, `$removeparam` and other options the
format lacks) is **skipped and counted**, never approximated. A rule that
blocks more than the list meant is how pages break.

**This bends "no build step".** The extension still loads plain files with
no build. The rule files are generated data, committed with the report, so
a reviewer sees exactly what ships. CLAUDE.md's Style section gains one
line saying so.

### In the extension

- **Manifest.**
  - `"permissions"` gains `"declarativeNetRequest"`.
  - A new `"declarative_net_request"` key lists the two rulesets in
    `rule_resources`, enabled by default.
  - Permission ledger row in the same commit.
- **A per-site off switch** in the popup: "Blocking on this site: On /
  Off".
  - **Off** adds one dynamic rule, `allowAllRequests` for that host,
    `resourceTypes` `main_frame` and `sub_frame`, above the list rules.
    Chrome: "Allow all requests within a frame hierarchy, including the
    frame request itself"; at equal priority, "allow or allowAllRequests >
    block".
  - **On** removes it.
  - The rule itself is the record: no separate list of sites is stored.
  - This is the one-step undo Lesson 10.15.1 §5 ("Protection Mode")
    requires before anything may block.
- **The popup summary,** computed when the popup opens, without pressing
  Scan.
  - `getMatchedRules({ tabId })` for the current tab. Chrome: available
    "to extensions with the `"declarativeNetRequestFeedback"` permission
    or having the `"activeTab"` permission granted for the `tabId`".
  - What comes back: each match's rule, ruleset, tab and time, **never the
    blocked request's address**.
  - Draft wording:
    - "Blocked 12 requests on this page: 9 matching EasyList (ads) rules
      and 3 matching EasyPrivacy (trackers) rules."
    - "WebSentinel didn't judge these requests itself: the lists decide
      what counts as an ad or a tracker."
    - With none: "No requests on this page matched the filter lists." Never
      "this page has no ads".
  - It can't name a blocked domain from a grouped rule: the match says which
    rule, not which of its domains. Naming domains is left open (§5).
- **The badge.** `setExtensionActionOptions({
  displayActionCountAsBadgeText: true })` shows a per-tab count on the
  toolbar icon. Chrome doesn't say what increments the count, so it's
  measured before the badge is relied on (§5). This takes the badge;
  Phase 9's new-tab notice, if built, would share it and is designed with
  it.

**Build notes, 2026-10-13 (Phase 10).** Three changes from the text
above, none to scope:

- **Regular expressions are skipped, not converted.** The lists write them
  in JavaScript's dialect and Chrome reads RE2; nothing offline can tell
  which ones Chrome would accept, and a rule Chrome rejects is only
  reported for unpacked builds. It's 29 lines of the two lists.
- **The switch's rule covers `main_frame` only.** With `sub_frame` too,
  switching a site off would also switch blocking off inside every other
  site that embeds it in a frame, which "off for this site" doesn't mean.
- **`$popup` rules are skipped** (2,958 in EasyList), as this record says
  for any option the format lacks. They name pop-up and pop-under
  destinations, so they bear on the Pirate Bay case. Approximating them as
  `main_frame` blocks would also block a person who goes to those
  addresses on purpose. That is a later decision, not a conversion detail.
  **Amended 2026-10-19:** decided in `0009-popup-blocking-phase.md`. The
  rules close a listed tab after a page opens it, rather than block an
  address.

**Build note, 2026-10-17 (Phase 12): the switch reloads the page.** "As
now, the page needs a reload" is replaced, by the maintainer's choice, with
what Brave Shields does. After a switch the service worker reloads the tab
with `chrome.tabs.reload()`, which needs no permission. It reloads only
once the allow rule and the hiding stylesheets are both changed, so the
page can't load under the old setting.
- **Costs, as with any reload:** anything typed and not yet sent is lost,
  and a page reached by submitting a form brings up Chrome's resubmission
  prompt.
- **Only the current tab reloads.** Other tabs on the site keep the old
  setting until reloaded.
- **If the reload fails,** the popup asks the person to reload.

**Note (2026-12-09):** decision 0051 (flag F40). "Reloading the page…"
stayed until the popup was opened again, since nothing told the panel the
reload had finished. Now the panel asks for the state again once its tab
has finished loading, so the line goes and the count for the new page load
shows. It reads the tab's id and loading status only.

### Phases

| Phase | Builds | Smoke-tested by |
| --- | --- | --- |
| 10 | The converter and report; the two rulesets; the manifest change; the per-site off switch | A fixture page whose requests match known list rules on `localhost`, with the fixture server's log showing which requests arrived; real sites, for breakage |
| 11 | The popup summary and the badge | The same fixture, and the counts compared with the server log |

---

## 3. Testing

- **Converter, in Node:**
  - each supported syntax converts to the expected rule;
  - each unsupported option is skipped and counted;
  - the output is identical when run twice;
  - the grouped domains, ungrouped, equal the list's domain lines.
- **Budget:** a test reads the committed rulesets and fails if the enabled
  static rules exceed 30,000, regex rules exceed 1,000, or a rule exceeds
  the size the converter measured.
- **Manifest:** the permission, the rulesets, and the ledger row together.
- **Popup:** the summary's wording for none, one list, both lists, and a
  failed `getMatchedRules()`.
- **The fixture, without leaving localhost.** EasyList has rules that
  match on a path alone. The fixture requests paths on `localhost:8000`
  that match chosen rules in the pinned lists. The test checks those rules
  are in the committed rulesets. The fixture server's log shows whether
  the requests arrived: blocked means they never did.
- **Brave.** Shields must be turned off for the fixture and the test
  sites, or Brave blocks first and WebSentinel's count reads 0. Its
  absence proves nothing then.
- **Real sites.**
  - thepiratebay.org: does the new tab still open with blocking on?
  - YouTube, the Guardian and a few others: is anything visibly broken?
  - Each site also with blocking switched off, to show the switch works.

---

## 4. Permissions and data

**`declarativeNetRequest`.** Chrome's permissions list gives it the
install warning "Block content on any page." (Lesson 10.15.2 §5, "What a
Manifest Change Would Cost", two reads.) That lesson measured that,
alongside an `<all_urls>` content script, adding it put no new line in the
install warnings Chrome computed. It also notes that a missing line isn't
the same as a missing capability. The ledger row says what it does
regardless. With this permission, block and allow rules need no host
permissions (Chrome: it "provides implicit access to `allow`,
`allowAllRequests` and `block` rules").

**`activeTab`** for the summary, if opening the popup grants it (§5).
Chrome's page says it "displays no warning message during installation"
and lasts "while the user is on that page".

**Not requested: `declarativeNetRequestFeedback`.** It would let the
summary name each blocked address. Its warning is "Read your browsing
history." (Lesson 10.15.2 §5), and the summary doesn't need addresses.

**Hard boundaries.**

1. *No secrets:* rules match request addresses inside the browser; no page
   content or field is read.
2. *Local-first:* the lists are bundled; nothing is fetched or sent.
   Fetching list updates would be a network call to a third party, so it
   is left out (§6).
3. *Minimum data:* the summary uses counts per ruleset, not addresses. The
   off switch's dynamic rules hold the hostnames the person switched off,
   kept by Chrome and removable from the popup. That's the only browsing-
   related data the feature keeps, and only by the person's choice.
4. *Calibrated claims:* "matching EasyList rules", never "malicious" or
   "dangerous". Which requests count as ads or trackers is the lists'
   call, and the summary says so.

---

## 5. Open questions, settled during the phases by measurement

- **Does opening the popup grant `activeTab`?** Chrome's page lists
  "Executing an action" and describes clicking the action. It doesn't say
  whether a popup counts.
  - If it does, the summary works as above.
  - If not, the choices go back to the maintainer: counts from the badge
    only, or `declarativeNetRequestFeedback` with its warning.
- **How many domains fit in one rule** under the 2KB compiled limit, and
  so how many rules the lists take.
- **How much of each list converts.** The conversion report answers it. If
  too much is skipped for blocking to be worth having, that comes back
  here.
- **What the badge counts.** Chrome's reference doesn't define the "action
  count".
- **Getting all matches.** `getMatchedRules()` is limited to 20 calls per
  10 minutes, with calls tied to a user gesture exempt. Matches more than
  five minutes old are dropped once their document is gone.
- **Breakage.** Which real sites break, and whether the off switch fixes
  them.
- **Pirate Bay.** Whether EasyList covers its pop-under script. If not,
  Phase 9's finding still reports it.

---

## 6. Still out of scope

- **Fetching list updates.** A network call to a third party, sending no
  browsing data. It needs its own exception to hard boundary #2, as the
  Pwned Passwords check got in decision 0001 §4.
  **Amended 2026-10-20:** the extension still never fetches, but the
  maintainer can refresh the bundled lists. `tools/filter-lists/refresh.js`
  runs on the maintainer's machine and works like this:
  - It downloads both lists from the addresses above, and checks each is
    the list it claims to be: first line, title, version and size.
  - It keeps a list only if its version is newer.
  - It converts with the same converter, and updates the version table in
    `LICENSE-filter-lists.md`.
  - If any step fails, it puts every file back.

  The tests and a Brave check follow, then a commit, as for any change to
  the rules. Distribution is local and unpacked (decision 0002), so a
  refresh reaches the extension when the maintainer reloads it. Hard
  boundary #2 is unchanged: nothing the extension sees is sent anywhere.
  The lists' own headers say "Expires: 4 days (update frequency)", and
  the version bundled on 2026-10-13 was seven days old when this was
  written.
- **Element hiding** (EasyList's 24,656 cosmetic rules). It needs injected
  styles, and later scripts. Blocked ads leave empty boxes until then.
  **Amended 2026-10-14:** plain-CSS element hiding is now in scope, per
  `0006-element-hiding-phase.md`, as Phase 11. The popup summary and badge
  move to Phase 12. Extended and procedural rules stay out.
- **Scriptlets.** uBlock's in-page fixes for anti-adblock and pop-under
  scripts need code in the page's own world. Phase 9 showed what can run
  in that world.
- **More lists.**
  - **uBlock Origin's lists:** the repository is GPL-3.0, with no list-
    specific statement.
  - **Peter Lowe's list:** no licence found, and its pages say only "Feel
    free to combine this list with yours or lists from other sites and put
    it up on the web". Ask before bundling.
  - **Paid lists:** later, as the maintainer said.
- **Blocking from WebSentinel's own findings** (the narrow scope §D
  described) and the user-managed Destination Blocking Ruleset of 0001 §1.
  Both could later share the dynamic rules the off switch uses.
- **Publishing.** Decision 0002 keeps distribution local. §D's question of
  whether ad blocking alongside deception detection is a second "single
  purpose" under the Chrome Web Store policy is unanswered, and gates any
  store submission.

---

## 7. Alternatives considered

- **Narrow, as decided 2026-09-30.** Rules only from findings and the
  person. Reversed by the maintainer on 2026-10-13: it leaves ordinary ads
  and pop-under scripts running.
- **Fetch the lists at run time.** Fresher, but a third-party call on a
  schedule (§6).
- **`declarativeNetRequestFeedback` for a richer summary.** It would name
  blocked addresses, at the cost of "Read your browsing history." and of
  keeping addresses at all. `onRuleMatchedDebug` is also "Only available
  for unpacked extensions".
- **Leave blocking to the browser or a separate ad blocker.** It works
  today, but the maintainer wants it integrated and explained.

---

## 8. Licence and distribution

Not legal advice: this is a plain reading of the licence texts, to be
checked before anything is published.

- **The converted rulesets are an adaptation of the lists.** Under CC
  BY-SA 3.0 they carry the same licence and credit.
  `extension/blocking/LICENSE-filter-lists.md` will state:
  - the sources and versions;
  - "The EasyList authors";
  - the licence chosen;
  - that the files were converted.
- **The repo has no licence file and no remote today,** so nothing is
  distributed and these terms mostly bite on publication. WebSentinel's
  own code needs a licence chosen before then. Keeping the rulesets as
  separate data files under their own licence keeps that choice open.

---

## Sources

- **EasyList:** https://easylist.to/ and its licence page,
  https://easylist.to/pages/licence.html (read 2026-10-13). Lists
  downloaded 2026-10-13 from https://easylist.to/easylist/easylist.txt and
  https://easylist.to/easylist/easyprivacy.txt, and counted by line
  pattern.
- **Other lists** (read 2026-10-13):
  - uBlock Origin Lite: https://github.com/uBlockOrigin/uBOL-home (its
    default lists; "GPL-3.0 license");
  - uBlock's lists: https://github.com/uBlockOrigin/uAssets ("GPL-3.0
    license");
  - Peter Lowe's list: https://pgl.yoyo.org/adservers/ (3,549 hostnames;
    no licence found).
- **Chrome for Developers** (read 2026-10-12 and 2026-10-13):
  - `declarativeNetRequest` reference:
    https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest
  - `activeTab`:
    https://developer.chrome.com/docs/extensions/develop/concepts/activeTab
- **Course:**
  - Lesson 10.15.1 §5 (the one-step undo);
  - Lesson 10.15.2 §3–§5 (reacting is not preventing; declarative rules;
    permission warnings), read 2026-10-12;
  - the MVP scope decisions' Addendum §D (`curriculum/`, not committed).
- **This repo:** decisions 0001 §1 and §4, 0002, 0004; `docs/phases.md`,
  2026-10-09 and 2026-10-12.
