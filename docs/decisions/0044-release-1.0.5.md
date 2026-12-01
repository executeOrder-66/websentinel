# WebSentinel — Release 1.0.5

**Date:** 2026-12-01
**Status:** Accepted 2026-12-01 by the maintainer ("choice A"): a short
Brave pass of the release fixture's steps 2, 4 and 13 before the tag (§3 A).
Asked for after decision 0034 §5's order reached its last two flags (F18
after Part 12, F14 after a scope decision).

**What it is.** Version 1.0.4 was tagged on 2026-11-27 (`v1.0.4`,
`docs/release-1.0.4.md`). Since then three decisions have changed the
extension, each built on its own branch, checked in Brave and merged; one
more closed a flag in documents only, and one fixed a check page's wording.
The manifest still says 1.0.4. As with 1.0.4 (decision 0039), a release
gives that state a version number, a record of what changed, and a tag;
Lesson 10.18.3 §4 ("The Git Tag"): a later change gets a new tag, never a
moved one.

**Why it needs a decision:** it changes the manifest's version.

---

## 1. What's in 1.0.5

| Decision | What changes for the person | Brave check |
| --- | --- | --- |
| 0041 (F10) | A long reason is shortened in the middle, keeping its start and its end, in the saved reports and the stored scan, so the explanation after a long file name stays | 2026-11-28 |
| 0042 (F17) | The settings page in cards, with a header band and blue buttons, light and dark; the download state a pill, "On" in green or "Off" in grey; "Added example.com to block list.", "Removed example.com from block list." and "Saved"; each blocked site on a red row with a no-entry mark | 2026-11-28 |
| 0043 (F33) | A page of 12,000 links with long names scans in under a second, not five: merging each kind of finding's reasons no longer compares each to all | 2026-12-01 |

Documents and check pages only: decision 0040 closed F9's buttons half as
an accepted limit (no page-scan rule reads a button's words), and the
release fixture's step 4 now reads the counts sentence on the full report
page, where WebSentinel shows it.

**Permissions:** none added. Nothing is sent anywhere, as before.

**Tests:** 1889 pass on `main` (1872 at 1.0.4).

**The release fixture's predictions don't change.** None of the three
changes alters what its scan finds or its reports' reasons, which are short;
its blocked-site step (13) quotes no message. Its Node test passes on `main`.

## 2. The release steps, as 1.0.4's

- **The version:** the manifest's `version` moves from `1.0.4` to `1.0.5`;
  the release fixture's step 2 ("The card reads WebSentinel 1.0.4") and its
  test follow.
- **`docs/release-1.0.5.md`:** what changed since 1.0.4 (§1), the MVP
  checklist and what's still open (§4).
- **The README's version paragraph** and `CLAUDE.md` name 1.0.5. Its known
  limitations don't change.
- **The tag:** after the maintainer approves the merge, an annotated tag
  `v1.0.5` on the merge commit, made locally. `v1.0.0` to `v1.0.4` aren't
  moved. Pushing and publishing stay the maintainer's (decision 0016 §10).

## 3. The Brave pass before the tag, the maintainer's choice

Each of the three decisions had its own Brave check. The release fixture
touches two of them: its scan (step 4, decision 0043's code) and its
blocked site, through the settings page (step 13, decision 0042's).

- **A (recommended): a short pass:** step 2 (the card reads WebSentinel
  1.0.5, with no Errors button), step 4 (Scan Page: High, 65/100 and the two
  findings; the counts sentence on the full report page), and step 13 (the
  blocked site, added and removed on the new settings page, with the
  warning page between);
- **B: the whole pass again,** in a new profile, all thirteen steps;
- **C: none:** tag on each decision's own check.

## 4. The MVP checklist and what's still open

- **The checklist** keeps its count: 17 met, 6 met in part, none not met.
  Line 11 ("Fake or misleading button heuristics") stays met in part, by the
  Allow rule (decision 0040).
- **Still open,** from `docs/integration-review.md`: F14 (never tested in
  Chrome) and F18 (the Allow rule reads neighbouring text). F9 is closed,
  and F10, F17 and F33 are resolved.

## 5. Hard boundaries

1. **Secrets:** no change.
2. **Local-first:** no change.
3. **Permissions:** none added.
4. **Claims:** the release notes say what each change does, checked in
   Brave and never in Chrome, installed unpacked.

## 6. Testing

- The version test: `1.0.5`, with a control on `main`'s files.
- The whole suite on the release branch.
- §3's Brave pass.

## 7. Not in it

Pushing the branch or the tag, publishing, a store listing, the Chrome
pass, and the untracked `docs/how-websentinel-works.md`,
`docs/how-websentinel-works-unwrapped.md` and `presentation/`, which this
decision doesn't touch.

## Build notes, 2026-12-01

- **The release steps, as §2:** the manifest says `1.0.5`, with the release
  fixture's step 2 and its test; `docs/release-1.0.5.md`; the README's
  version paragraph; `CLAUDE.md`.
- **Predictions,** hashed before the first run (SHA-256 beginning
  `b456a960`, 2026-12-01 11:41 UTC):
  - **with the change:** 1889 of 1889 pass, as predicted;
  - **positive control** (`main`'s whole tree, this branch's tests):
    exactly the version test failed (`main` says 1.0.4), as predicted.
- **No mutation checks:** the release changes one value, which the control
  shows the version test reads.
- **Not verified yet:** §3's short Brave pass; Chrome.

## Brave pass, 2026-12-01 (§3 A)

The maintainer, Brave, WebSentinel reloaded (screenshots):
- **Step 2:** the card read "WebSentinel 1.0.5", with no Errors button.
- **Step 4:** the popup showed "Highest severity: High", "Risk score:
  65/100.", "Unusual link address" at High on 3 parts and "Password or
  payment form sends to another site" at Medium on 1 part. The full report
  page read "Checked 153 parts of the page, including 11 links, 4 buttons, 2
  forms and 1 embedded frame." and the same findings and reasons.
- **Step 13:** clicking "Blocked site" opened WebSentinel's warning page for
  `blocked-release.localhost` (`http:`, port 8000), with Go back, Open it
  once, Stop blocking this site and Open settings.
- **Not in the screenshots:** the settings page's "Added
  blocked-release.localhost to block list." and "Removed ... from block
  list." for this site; the same messages were seen for `example.com` in
  decision 0042's check.

As predicted. Release 1.0.5 is ready to tag.
