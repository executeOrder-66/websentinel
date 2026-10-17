# WebSentinel — Element Hiding Phase

**Date:** 2026-10-14
**Status:** Accepted 2026-10-14 by the maintainer, with the cost plan in §1, §6 and §8.
**Amends:** decision 0005 §6, which leaves out "Element hiding (EasyList's
24,656 cosmetic rules). It needs injected styles, and later scripts.
Blocked ads leave empty boxes until then."

The maintainer chose on 2026-10-14 to do this before Phase 11's popup
summary. Phase 10's Brave pass showed the cost of leaving it out: the
Guardian's top ad slot stays a large empty box once its ad is blocked
(`docs/phases.md`, 2026-10-13). No lesson covers element hiding, so this
record rests on Chrome's documentation (read 2026-10-14) and measurement.

---

## 1. What the lists ask for

Counted on the pinned EasyList (`202610131011`), 2026-10-14:

| Kind | Rules | Example |
| --- | --- | --- |
| Generic: hide on every site | 13,634 | `##.ad-slot-container` |
| Site-specific | 10,391, across 7,808 sites | `theguardian.com##.js-top-banner` |
| Exceptions: don't apply a generic rule here | 337, on 517 sites | `example.com#@#.ad-slot` |
| Extended or procedural (`#?#`, `#$#`, `:-abp-has`, `:has-text`…) | 290 | not CSS; skipped |

EasyPrivacy adds 36 more. The Guardian's empty box is
`div.top-banner-ad-container` holding `aside.ad-slot-container`, and both
classes have generic rules. Site-specific rules alone wouldn't hide it.

Written as one CSS rule per selector, the generic rules come to about 685
KB. One rule per selector matters: in CSS an invalid selector drops only
the rule it's in. So a selector Chrome doesn't support (a list may use one
newer or older than Brave's engine) costs that one rule, not its
neighbours. Nothing offline can check every selector the way Chrome
parses it.

**Where the cost would be.** As I understand Chrome's style engine (not
checked in its documentation), a rule is indexed by the class, id or tag at
the end of its selector. An element is then checked only against rules
carrying one of its own classes or ids, so most of a large stylesheet never
meets a given element. The generic selectors, by what ends them (a rough
parse, so a handful may be misfiled):

| Ends in | Selectors | Example |
| --- | --- | --- |
| A class | 8,948 | `.ad-slot-container` |
| An id | 4,256 | `#dfp-ad--top-above-nav` |
| An attribute or tag only | about 430 | `[data-ad-name]`, `[href^="https://…"] > img` |

So 97% are indexed, and the about 430 left are the ones checked against
many elements. The benchmark in §6 tests whether this reading holds.

---

## 2. Choosing how to apply them

Three ways to put a stylesheet into pages, from Chrome's documentation:

| Way | Applied | Follows the off switch? | Needs |
| --- | --- | --- | --- |
| A `css` file in a manifest `content_scripts` entry | "before any DOM is constructed or displayed for the page" | **No.** Its `exclude_matches` is fixed in the manifest | Nothing new |
| `chrome.scripting.registerContentScripts()` with `css` files | At page start, by the browser, with no message per page; registrations persist ("The default is true") | **Yes.** `updateContentScripts()` can change `excludeMatches` | `"scripting"` "plus the host permissions for the pages" |
| `chrome.scripting.insertCSS()`, per page, from the service worker | After a message from the page, so possibly after first paint | **Yes**, decided per page | The same |

The manifest file is ruled out. Lesson 10.15.1 §5 ("Protection Mode")
requires a one-step undo before anything blocks, and Phase 10's off switch
is that undo. A generic rule that hides real content on some site would be
unfixable from the popup.

**Proposed: register the generic stylesheet; insert the site-specific
rules per page.**

- **Generic rules:** registered content scripts, in **two stylesheets**:
  - `generic-indexed.css`: the 97% that end in a class or id;
  - `generic-unindexed.css`: the about 430 that don't.

  The split costs nothing in what's hidden. It lets the two be timed
  apart, and dropped or handled differently if one turns out slow. Each is
  registered with:
  - `matches: ["<all_urls>"]`, `runAt: "document_start"`, top frame only;
  - `excludeMatches` listing the switched-off sites and the 517 exception
    sites.

  The browser applies them as a page starts, with no round trip, so the
  common case shows no flash of the ad box.
- **Site-specific rules:** the content script that already runs at
  `document_start` (it holds the new-tab observer) sends the hostname once.
  The worker looks the site up in `blocking/hiding/sites.json` and calls
  `insertCSS()` for that tab and frame, unless the site is switched off.
  - These may apply a moment after first paint. Whether that shows is
    measured.
  - 7,808 sites is too many to register one script each, and CSS can't
    name a host.
- **Exception sites** get no generic rules at all, only their own
  site-specific ones. Removing just the excepted selectors would need a
  generic stylesheet per site, about 685 KB each. That's less hiding on
  517 sites and no breakage. A finer version is later work.
- **The off switch** stays one button.
  - Switching a site off adds its DNR allow rule (Phase 10), adds the site
    to the generic script's `excludeMatches`, and stops the worker
    inserting site-specific rules there.
  - Switching back on reverses all three.
  - The DNR rules stay the one record: `excludeMatches` is rebuilt from
    them, never stored on its own.
  - As now, the page needs a reload. (Since 2026-10-17 the worker
    reloads it: decision 0005 §2's build note.)

---

**Build notes, 2026-10-14.** Changes from the text above, found while
building:

- **The real-site threshold moves from YouTube to the Guardian.**
  `youtube.com` is one of EasyList's 517 exception sites, so under this
  section's own design the generic stylesheets never apply there, and
  measuring them on YouTube would measure nothing. The Guardian's front
  page is heavy, and both kinds of hiding apply there.
  - The threshold is unchanged: 50 ms of added style time.
  - The benchmark fixture stays the main measurement.
  - CNN, Amazon, MSN and Forbes are exception sites too, and get only their
    site-specific rules.
- **A wildcard site entry is dropped on its own**, such as `tripadvisor.*`
  (any top-level domain), and the rule still applies to its other sites.
  At first the whole rule was skipped. That would have lost EasyList's
  `##.ad` for 250-odd news sites, `cnn.com` and `nytimes.com` among them,
  because one entry in the list was a wildcard. 92 entries
  are dropped this way, and 223 rules naming only wildcards are skipped.
- **Style rules are skipped as such.** The 40 `site##selector {css}`
  rules restyle elements rather than hide them.
- **Host permissions were needed** (§3's fallback, taken 2026-10-16).
  Without them Brave registered both generic stylesheets, but applied
  them to no page. It also refused `insertCSS` with "Cannot access
  contents of the page. Extension manifest must request permission to
  access the respective host."
- **Site-specific CSS is inserted with the `USER` origin.** The page's own
  `!important` styles then can't undo a hidden element. The registered
  generic stylesheets have no origin option.

## 3. Permissions

- **`"scripting"`**, new. Chrome's permissions list gives it the
  description "Gives access to the chrome.scripting API." and no install
  warning.
- **Host permissions.** Chrome's scripting reference asks for "host
  permissions for the pages", and doesn't say whether the content-script
  `<all_urls>` match already counts. Lesson 10.15.2 §4 measured a case
  where it didn't: a `declarativeNetRequest` redirect was ignored until
  `host_permissions` was added.
  - **Build without `host_permissions` first.** If Brave refuses to
    register or insert, add `"host_permissions": ["<all_urls>"]`.
  - That lesson measured that it adds no line to the install warnings
    alongside the existing content script. But it does make every tab's
    address readable to the worker (§5, "No warning is not no
    capability").
  - WebSentinel wouldn't read them, and the Phase 9 test that fails if the
    tab relay touches anything but `openerTabId` and `incognito` stays.
- **Ledger rows** for each, in the commit that adds them.

---

## 4. The converter and the files

`tools/filter-lists/convert.js` gains the hiding rules of both lists. It
writes:

- `extension/blocking/hiding/generic-indexed.css` and
  `generic-unindexed.css`: one `selector { display: none !important; }` per
  generic selector, split by what ends the selector (§1). Duplicates are
  removed.
- `extension/blocking/hiding/sites.json`: hostname → that site's selectors.
  A rule naming several sites goes under each, and a rule for `example.com`
  covers its subdomains, as in the lists.
- `extension/blocking/hiding/exception-sites.json`: the sites the generic
  stylesheet skips.
- Report entries: converted, and skipped by reason (extended syntax,
  procedural pseudo-classes, `~` site exclusions if any appear).

The CC BY-SA notice (`LICENSE-filter-lists.md`) is extended to these files.
They're converted from the same lists.

---

## 5. Hard boundaries

1. *No secrets:* stylesheets read nothing. The content script sends only
   `location.hostname`, as Phase 10's switch does.
2. *Local-first:* everything is bundled; nothing is fetched or sent.
3. *Minimum data:* no new data is kept. The capability cost of host
   permissions, if they're needed, is §3's.
4. *Calibrated claims:* nothing user-facing claims anything about hidden
   elements. The popup's source line already names the lists.

---

## 6. Testing

- **Converter, in Node:**
  - generic, site-specific and exception rules each land in the right
    file;
  - extended and procedural rules are skipped and counted;
  - output is identical when run twice;
  - the committed files match a fresh conversion.
- **Worker:**
  - the hostname message inserts that site's CSS and nothing else;
  - nothing is inserted for a switched-off site;
  - `excludeMatches` follows the switch;
  - a malformed hostname is refused;
  - private windows are left alone, as in Phase 10.
- **Fixture:**
  - `blocking-page.html` gains an element under a generic rule
    (`.ad-slot-container`) and a control element;
  - the page reports each one's computed `display`;
  - the switch shows them again after a reload.
- **Brave**, with Shields off:
  - the fixture;
  - the Guardian, where the empty top box should be gone;
  - YouTube and a few other sites, checking for hidden real content, and
    the switch fixing it;
  - **flash:** whether site-specific rules visibly arrive late.
- **Cost, measured before anything is optimised.**
  - **A benchmark fixture,** `tests/fixtures/hiding-benchmark.html`.
    - It builds a few thousand elements with ordinary and ad-like class
      names and ids, plus elements that only the attribute and tag
      selectors would check.
    - It times the style work each causes, with `performance.now()`
      around a forced style recalculation.
    - It's run with blocking on and off for `localhost`. The per-site
      switch also removes the generic stylesheets, so it's the on/off
      toggle.
    - Repeated runs, with the medians recorded.
  - **Real pages:** YouTube and the Guardian in the DevTools Performance
    panel, comparing time spent recalculating styles with the site
    switched on and off.
  - **The threshold, set in advance (a judgment, not a published
    figure):** if generic hiding adds **more than 50 ms** of style time on
    YouTube's home page, the slow part moves to a fallback (§8) before
    this phase is done. (Moved to the Guardian's front page at build: see
    §2's build notes.)
    - If the cost is in `generic-unindexed.css`, those 430 rules go first:
      dropped, or made site-specific where the lists allow.
    - If it's across the board, lazy generic hiding (§8) replaces the
      registered stylesheets.

---

## 7. Open questions, settled by measurement

- Do registration and insertion need `host_permissions`, or does the
  content-script match suffice?
- Does a registered stylesheet apply before first paint, like a manifest
  one? The documentation says so only for the manifest key.
- Is the generic stylesheets' cost under the 50 ms threshold on YouTube
  (§6)? And does the indexing reading in §1 hold, so that the unindexed
  3% is where the cost is?
- Does `excludeMatches` take 517+ patterns without trouble?

---

## 8. Fallbacks, recorded but not built

Built only if §6's measurement crosses the threshold:

- **Lazy generic hiding,** which uBlock Origin uses.
  - A small content script lists the class names and ids present on the
    page and asks for only the generic rules keyed by them, typically
    dozens.
  - It watches for added elements and repeats.
  - **Kept:** the same hiding wherever those classes appear.
  - **Costs:** more code, JavaScript running as the page changes, and a
    possible flash before the box is hidden.
- **Generic hiding as a setting.** Site-specific hiding stays on
  everywhere. uBlock Origin Lite's FAQ (read 2026-10-14): "by default
  there is no generic cosmetic filtering in uBOL", and one has to "raise
  the blocking mode to Complete to benefit from generic cosmetic
  filtering". Here it would default to on, since the Guardian's box needs
  generic rules.

## 9. Still out of scope

- Extended and procedural hiding rules, and scriptlets: they need code in
  the page (decision 0005 §6).
- Hiding inside iframes (`allFrames`). Top frame only for now: the network
  rules already block most ad frames' content.
- A finer exception mechanism than skipping generic rules on exception
  sites.
- Phase 11's popup summary, which comes next. Whether it should count
  hidden elements is decided there.

---

## Sources

- **Chrome for Developers**, read 2026-10-14:
  - `chrome.scripting` reference (permissions, `insertCSS`,
    `registerContentScripts`, `updateContentScripts`):
    https://developer.chrome.com/docs/extensions/reference/api/scripting
  - content scripts (the `css` key's timing):
    https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
  - permissions list (`"scripting"`):
    https://developer.chrome.com/docs/extensions/reference/permissions-list
- **uBlock Origin Lite FAQ**, read 2026-10-14:
  https://github.com/uBlockOrigin/uBOL-home/wiki/Frequently-asked-questions-(FAQ)
- **Course:** Lesson 10.15.1 §5 (one-step undo); Lesson 10.15.2 §4–§5
  (host permissions and declarative rules; capabilities without
  warnings).
- **This repo:**
  - EasyList and EasyPrivacy as pinned for decision 0005, counted
    2026-10-14;
  - `docs/phases.md`: Phase 10's Brave passes, 2026-10-13 and 2026-10-14.
