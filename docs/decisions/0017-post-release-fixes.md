# WebSentinel — Post-Release Fixes

**Date:** 2026-11-03
**Status:** Accepted 2026-11-03 by the maintainer ("approve"), all three
parts as drafted.

**Why this is a decision of its own.** Three of the integration review's
flags (`docs/integration-review.md` §7) change features that earlier
decisions settled, so each needs approval before it's built:
- **F15:** the dashboard's wording (decision 0013);
- **F16:** the Reports section's tab picker (decisions 0014 and 0015);
- **F5:** three pages' security policy (decisions 0010 and 0013).

Each part below is a decision on its own, and can be approved or set aside
on its own. They would be built together on one branch and checked in one
Brave pass, as the housekeeping of 2026-10-24 was.

**Already done on that branch, as housekeeping:** F1. Brave's indexed
rulesets are untracked and `extension/_metadata/` is ignored. That changes
no behaviour, so it needed no decision.

---

## A. Say "finding events" where the dashboard counts events (F15)

**The problem,** seen in the Brave pass of 2026-11-01:
- a tab scanned five times counts each of its findings five times;
- the Overview's row "Findings: 25" reads like 25 problems;
- the note under the table says these aren't problems, and the reports
  already call them "Finding events". The dashboard doesn't.

**The change,** wording only:

| Where | Now | Proposed |
| --- | --- | --- |
| Overview's table | "Findings", "Findings: high", "Findings: medium", "Findings: low", "Findings: other level" | "Finding events", "Finding events: high", and so on |
| Findings section, first sentence | "Findings in the activity record, by name and level." | "Finding events in the activity record, by name and level." |
| Findings section, table caption | "Findings by name and level" | "Finding events by name and level" |

**What stays:**
- the section's name, "Findings", in the navigation;
- the counting itself: the record logs what WebSentinel was asked to do,
  each time (decision 0013 §4).

**Left out:**
- **a count of distinct kinds of finding.** The Scans section already shows
  each tab's newest scan, and a second number beside the events would need
  its own explanation.

---

## B. Name a tab by the site of its newest scan (F16)

**The problem:** the picker reads "Tab 864431367, 40 events", and a person
can't tell which tab that is. The activity record keeps no address, by
design (decision 0013). But a tab's stored scan, `scan:<tabId>`, holds the
site it scanned. The Page Scan Report already shows that site in the same
section (decision 0015).

**The change,** in both pickers:

| Picker | Now | Proposed |
| --- | --- | --- |
| Tab Activity Report, a tab with a stored scan | Tab 864431367, 40 events | localhost:8000 (newest scan), 40 events, tab 864431367 |
| Tab Activity Report, a tab without one | Tab 864431368, 12 events | A tab with no scan, 12 events, tab 864431368 |
| Page Scan Report | Tab 864431367 | localhost:8000, tab 864431367 |

**The details:**
- **The tab number stays at the end,** because the Tab Activity Report's
  text names the tab by it ("This report covers 40 events from tab
  864431367"). The label and the report then match.
- **"(newest scan)" says where the name comes from.** A tab's events can
  come from more than one page, and the label shouldn't say they all came
  from that site.
- **The site is shown as the popup shows it** ("localhost:8000"), not
  defanged: this is the screen, not a saved file. It's shown only if it's a
  plain ASCII hostname with an optional port, the form the browser's
  address parser gives. Anything else is treated as no scan.

**What stays:**
- **the reports' own text.** The Tab Activity Report holds no site,
  decision 0014's rule.
- **what's stored.** Nothing new is kept; the label reads a record that's
  already there.

---

## C. Give the popup, settings and warning pages the dashboard's policy (F5)

**The problem:** the dashboard and the full report page carry a `<meta>`
Content Security Policy that blocks all network requests from the page.
The popup, the settings page and the warning page have only the MV3
default for extension pages: "script-src 'self'; object-src 'self';"
(Chrome's manifest `content_security_policy` reference, read
2026-11-03). That has no `connect-src` and no `default-src`, so it
doesn't block network requests.

**The change:** the same `<meta>` in all three:

```
default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'
```

**Checked on 2026-11-03,** in the three pages and their scripts:
- they load only their own scripts and stylesheets;
- they have no inline `style` attribute, inline handler, image or network
  request;
- they set styles only through `style.setProperty()`, which the dashboard
  already does under this policy (Brave-checked in Phase 20);
- a new test fails if any extension page lacks the policy.

**The alternative, not recommended:** one policy in `manifest.json`
(`content_security_policy.extension_pages`), for every page at once. It's
tidier, but it changes the manifest for something the pages already do one
way, and it would need checking against Chrome's rules for that key.

---

## Testing

- **A:** the dashboard tests' expected labels change. A mutation check
  confirms they fail on the old words.
- **B:** the picker with a scanned tab, a tab without a scan, two tabs on
  the same site, and stored hosts that aren't plain hostnames (text, an
  address with a path, a script). Mutation checks on the hostname check
  and the fallback.
- **C:** the policy test over every `.html` page in `extension/`, with a
  page left out to show it fails.
- **Brave:**
  - the popup's buttons;
  - the settings page: add and remove a site, turn download checks on and
    off;
  - the warning page's buttons;
  - the dashboard's Overview and pickers.

---

## Build notes, 2026-11-03

- **B's hostname check:**
  - lowercase labels of letters, digits and inner hyphens, at most 63
    characters each;
  - or an IPv4 address, or a bracketed IPv6 one;
  - then an optional port of up to 5 digits;
  - 260 characters in all.

  A tab that two stored records claim names no site, as the Page Scan
  Report lists it nowhere.
- **C needed no change to any page's code:** the three pages already
  loaded only their own files.
- **Tests:** 905 pass, and 16 of 16 mutation checks were caught after one
  test gap was closed (`docs/phases.md`).
- **The Brave check, 2026-11-03,** confirmed A, B and C. It found one
  sentence that was false for the Page Scan Report and wasn't covered by
  this decision. After a tab without a scan was picked, the report said
  "has nothing in the activity record now". It now says "The tab you chose
  has no stored scan, so another tab's scan is shown." (906 tests).

---

## Still out of scope

The review's other flags (F2–F4, F6–F14, F17, F18), each for its own
decision later. That includes F17, the settings page's styling, which can
come in a later pass.
