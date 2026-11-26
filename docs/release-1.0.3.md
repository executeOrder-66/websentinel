# WebSentinel 1.0.3

**Release date:** pending the short Brave pass and the maintainer's
approval (decision 0033). The annotated tag `v1.0.3` goes on the merge
commit that brings this version to `main`. `v1.0.0`, `v1.0.1` and `v1.0.2`
stay where they are (Lesson 10.18.3 §4, "The Git Tag": a later change gets
a new tag, never a moved one).

**What 1.0.3 is:** 1.0.2 (`docs/release-1.0.2.md`) with two decisions
since, each built on its own branch and checked in Brave. It's checked in
Brave, never in Chrome, and installed unpacked.

## What changed since 1.0.2

- **A fake name in front of a link's site is reported.** In
  `https://bank.example@other.example/`, everything before the "@" is a
  user name and the link goes to `other.example`. "Unusual link address"
  now reports such a link at Medium, naming only the site after the "@";
  the name and any password are never shown (decision 0031; flag F4).
  Brave follows such a link without a warning.
- **Forms get the new-tab check links have.** A new finding, "Form lets the
  new tab redirect this page" (Low), reports a form that sends to another
  site in a new tab with `rel="opener"`, or in a named window without
  `rel="noopener"`, whether the target is the form's own, a button's
  `formtarget` or the page's `<base target>` (decision 0032; flag F30).
- **A link or form aimed at a frame on the same page** loads inside that
  frame, and is no longer reported as opening a window (decision 0032).

## Permissions

None added. Nothing is sent anywhere, as before.

## The MVP checklist

1.0.0's checklist (`docs/release-1.0.0.md` §3) keeps its count: 15 met, 6
met in part, 2 not met. Line 7 ("Basic suspicious URL heuristics") gains
the name before a site, which Lesson 12.3.1 §6 ("Evasion: Forms the
Signals Do Not See") lists as "Misleading URL syntax". Line 5 ("New-tab
indicators") gains forms and stays met in part: a plain new-tab link isn't
flagged, by design.

## Tests

1770 pass (1702 at 1.0.2). The release fixture's leak test reads every
field a scan records, the forms' new ones included.

## Still open

From `docs/integration-review.md`:
- **F3:** no cap on tabs or on a scan record;
- **F6:** a page can tell Inspect Mode is on;
- **F7:** two failure paths never tried in a browser;
- **F9:** no rule reads the button or frame observations;
- **F10:** a long reason cut at 300 characters can lose its own words;
- **F12:** pop-ups are closed after they open;
- **F13:** same-tab navigations aren't paired with presses;
- **F14:** never tested in Chrome;
- **F17:** the settings page is plain;
- **F18:** the Allow rule reads neighbouring text.

F4 and F30 are resolved in this release.
