# WebSentinel 1.0.4

**Release date:** 2026-11-27, after the short Brave pass (decision 0039
§3). The annotated tag `v1.0.4` is on the merge commit that brings this
version to `main`. `v1.0.0`, `v1.0.1`, `v1.0.2` and `v1.0.3` stay where they
are (Lesson 10.18.3 §4, "The Git Tag": a later change gets a new tag, never
a moved one).

**What 1.0.4 is:** 1.0.3 (`docs/release-1.0.3.md`) with four decisions
since, each built on its own branch and checked in Brave. It's checked in
Brave, never in Chrome, and installed unpacked. With it, every one of the
proposal's 23 essential MVP lines is met or met in part.

## What changed since 1.0.3

- **Another site's frame over the page is reported.** A new finding,
  "Another site's frame covers this page" (Medium), for a frame whose
  address is on another site, that covers more than 70% of the window, can
  be seen and takes clicks, and lies over the page's own links, buttons or
  fields by the browser's hit test. Inspect Mode checks a selected frame
  the same way. Nothing inside a frame is read (decision 0037; flag F9's
  frames; MVP line 10).
- **Short links are reported.** A new finding, "Link goes through a link
  shortener" (Low), for a link to a host on a public list of
  link-shortening services. WebSentinel never opens a short link or asks
  the service where it leads: that would tell the service the link was
  seen (decision 0038; MVP line 6).
- **When WebSentinel doesn't answer,** the popup, the dashboard and the
  warning page say so after 15 seconds, "WebSentinel didn't answer.
  Reloading it from the browser's extensions page may help.", instead of
  waiting for good (decision 0035; flag F32).
- **A stored scan keeps each finding's first 25 reasons,** each at most
  1,000 characters. The full report page and the Page Scan Report say how
  many more like them weren't kept (decision 0036; flag F3).

## Permissions

None added. Nothing is sent anywhere, as before.

## Bundled data

Besides EasyList and EasyPrivacy, the extension carries
PeterDaveHello/url-shorteners' list of link-shortening services, 1,454
domains, under Creative Commons Attribution-ShareAlike 4.0, credited in
`extension/detection/LICENSE-shortener-hosts.md`. It's updated only by a
maintainer, with `tools/shortener-list/refresh.js`; the extension never
fetches it.

## The MVP checklist

1.0.0's checklist (`docs/release-1.0.0.md` §3, which stays as that
release's record) now counts **17 met, 6 met in part, none not met** (15,
6 and 2 at 1.0.3):
- **Line 6, "Shortened URL detection": met,** by the public list. A short
  link's destination is never looked up, and a service missing from the
  list isn't recognised.
- **Line 10, "Basic suspicious iframe analysis": met,** by the frame rule,
  with the overlay rule's nearly transparent frames. Hidden frames aren't
  reported, as Lesson 11.2.5 §3 ("Large Hidden Iframes") found right, and
  nothing inside a frame is read.

## Tests

1872 pass (1770 at 1.0.3). The release fixture's predictions don't change:
neither new rule reports anything on its page. Its leak test reads every
field a scan records, the frames' new ones included.

## Still open

From `docs/integration-review.md`:
- **F9:** no rule reads the button observations (its frames half is done);
- **F10:** a long reason cut at 300 characters can lose its own words;
- **F14:** never tested in Chrome;
- **F17:** the settings page is plain;
- **F18:** the Allow rule reads neighbouring text;
- **F33:** a very large page can take longer to scan than the popup waits.

F3, F7 and F32 are resolved; F6, F12 and F13 are closed as accepted limits
(decision 0034).
