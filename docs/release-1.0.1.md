# WebSentinel 1.0.1

**Release date:** 2026-11-03. The annotated tag `v1.0.1` is on the merge
commit that brings this version to `main`. `v1.0.0` stays where it was
(Lesson 10.18.3 §4: a later change gets a new tag, never a moved one).

**What 1.0.1 is:** 1.0.0 (`docs/release-1.0.0.md`) with the post-release
fixes of decision 0017. It's checked in Brave on 2026-11-03, never in
Chrome, and installed unpacked. The MVP checklist and the known
limitations are 1.0.0's, unchanged.

## What changed since 1.0.0

- **The dashboard says "Finding events"** where it counts them. A re-scan
  records its findings again, and the old "Findings: 25" read like 25
  problems (decision 0017 A; integration review F15).
- **The Reports pickers name a tab by its newest scan's site:** for
  example, "localhost:8000 (newest scan), 40 events, tab 864431367"
  (decision 0017 B; F16).
- **The popup, settings and warning pages carry the dashboard's page
  security policy,** which blocks network requests from those pages
  (decision 0017 C; F5).
- **A false sentence is fixed.** For a tab with no stored scan, the Page
  Scan Report now says "The tab you chose has no stored scan, so another
  tab's scan is shown." It used to say the tab had "nothing in the activity
  record now".
- **Brave's generated rule indexes are no longer tracked in git** (F1). That
  changes nothing in the extension.

The manifest's `version` is `1.0.1`, checked against Chrome's format rules
by `tests/release-fixture.test.js`.

## Still open

The integration review's other flags (`docs/integration-review.md` §7),
including F19, found in decision 0017's Brave check: a page that can't be
scanned is logged as an error.
