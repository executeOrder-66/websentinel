# WebSentinel 1.0.5

**Release date:** 2026-12-01, after the short Brave pass (decision 0044
§3). The annotated tag `v1.0.5` is on the merge commit that brings this
version to `main`. `v1.0.0` to `v1.0.4` stay where they are (Lesson
10.18.3 §4, "The Git Tag": a later change gets a new tag, never a moved
one).

**What 1.0.5 is:** 1.0.4 (`docs/release-1.0.4.md`) with three decisions
since that change the extension, each built on its own branch and checked
in Brave. It's checked in Brave, never in Chrome, and installed unpacked.

## What changed since 1.0.4

- **A redesigned settings page.** A header band, each setting in a card,
  blue buttons, light and dark. The download checks show "On" in a green
  pill or "Off" in a grey one, with any explanation under the button.
  Adding or removing a site says which ("Added example.com to block list.",
  "Removed example.com from block list."), a changed choice says "Saved",
  and each blocked site sits on a red row with a no-entry mark (decision
  0042; flag F17).
- **Long reasons keep their point.** A reason too long for the saved
  reports (300 characters) or the stored scan (1,000) is shortened in the
  middle, keeping its start and its end, so the explanation after a long
  file name isn't lost (decision 0041; flag F10).
- **Very large pages scan quickly.** A page of 12,000 links with long names
  took about 5 seconds to scan, a third of the popup's wait; it now takes
  under a second. The findings are the same (decision 0043; flag F33).
- **No page-scan rule for buttons,** by decision: neither the course's
  measurements nor 25 real front pages showed a sign a scan can see that
  tells a misleading button from an ordinary one (decision 0040; flag F9).

## Permissions

None added. Nothing is sent anywhere, as before.

## The MVP checklist

17 met, 6 met in part, none not met, as at 1.0.4. Line 11 ("Fake or
misleading button heuristics") stays met in part, by the Allow rule.

## Tests

1889 pass (1872 at 1.0.4). The release fixture's predictions don't change;
its step 4 now reads the counts sentence on the full report page, where
WebSentinel shows it.

## Still open

From `docs/integration-review.md`:
- **F14:** never tested in Chrome;
- **F18:** the Allow rule reads neighbouring text.

F9 is closed, and F10, F17 and F33 are resolved in this release.
