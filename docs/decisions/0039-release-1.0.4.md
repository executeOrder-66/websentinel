# WebSentinel — Release 1.0.4

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("choice A"): a short
Brave pass of the release fixture's steps 2 and 4 before the tag (§3 A).
Sixth in decision 0034 §5's order, after both missing MVP lines were
closed.

**What it is.** Version 1.0.3 was tagged on 2026-11-27 (`v1.0.3`,
`docs/release-1.0.3.md`). Since then four decisions have changed the
extension, each built on its own branch, checked in Brave and merged, and
two more steps changed only documents. The manifest still says 1.0.3. As
with 1.0.3 (decision 0033), a release gives that state a version number, a
record of what changed, and a tag; Lesson 10.18.3 §4 ("The Git Tag"): a
later change gets a new tag, never a moved one.

**Why it needs a decision:** it changes the manifest's version.

---

## 1. What's in 1.0.4

| Decision | What changes for the person | Brave check |
| --- | --- | --- |
| 0035 (F32) | When WebSentinel doesn't answer within 15 seconds, the popup, the dashboard and the warning page say "WebSentinel didn't answer. Reloading it from the browser's extensions page may help." instead of waiting for good | 2026-11-27 |
| 0036 (F3) | A stored scan keeps each finding's first 25 reasons, each at most 1,000 characters; the full report page and the Page Scan Report say how many more weren't kept | 2026-11-27 |
| 0037 (F9's frames, MVP line 10) | A new finding, "Another site's frame covers this page" (Medium), for another site's frame over most of the window and the page's own controls; Inspect Mode checks a selected frame | 2026-11-27 |
| 0038 (MVP line 6) | A new finding, "Link goes through a link shortener" (Low), for a link to a host on a public list of link-shortening services, which is bundled and never fetched; no short link is opened | 2026-11-27 |

Documents only: decision 0034 (F6, F12 and F13 closed as accepted
limits) and the check of F7, which found F32.

**Permissions:** none added. Nothing is sent anywhere, as before.

**Bundled data:** besides the filter lists, the extension now carries
PeterDaveHello/url-shorteners' list under CC BY-SA 4.0, credited in
`extension/detection/LICENSE-shortener-hosts.md` (decision 0038).

**Tests:** 1872 pass on `main` (1770 at 1.0.3).

**The release fixture's predictions don't change.** Its one frame holds
inline text (srcdoc) and its links name reserved hosts only, so neither new
rule reports anything on it; its Node test passes on `main`. The leak test
reads every field a scan records, decision 0037's frame box, styles and
covered controls included, and passes.

## 2. The release steps, as 1.0.3's

- **The version:** the manifest's `version` moves from `1.0.3` to `1.0.4`;
  the release fixture's step 2 ("The card reads WebSentinel 1.0.3") and its
  test follow.
- **`docs/release-1.0.4.md`:** what changed since 1.0.3 (§1), the MVP
  checklist, and what's still open (§4).
- **The README:** its version paragraph and its count of MVP lines (§4),
  and its "Known limitations": shortened links leave "Not checked", and
  two lines join it, that short links are recognised only by a public list
  and never opened, and that the list is bundled and updated only by a
  maintainer, as the filter lists are. "What happens inside embedded
  frames" stays: nothing inside a frame is read.
- **`CLAUDE.md`** names 1.0.4.
- **The tag:** after the maintainer approves the merge, an annotated tag
  `v1.0.4` on the merge commit, made locally. `v1.0.0` to `v1.0.3` aren't
  moved. Pushing and publishing stay out (decision 0016 §10).

## 3. The Brave pass before the tag, the maintainer's choice

Each of the four decisions had its own Brave check, all on 2026-11-27. The
release fixture's predictions are unchanged, but two new rules run on its
page now.

- **A (recommended): a short pass:** step 2 (the card reads WebSentinel
  1.0.4, with no Errors button) and step 4 (Scan Page: "Highest severity:
  High", 65/100, and the same two findings, so neither new rule adds one on
  the release page);
- **B: the whole pass again,** in a new profile, all thirteen steps;
- **C: none:** tag on each decision's own check. Step 2's version line
  would then be unchecked in Brave.

## 4. The MVP checklist and what's still open

- **The checklist** (`docs/release-1.0.0.md` §3, which stays as 1.0.0's
  record) moves from 15 met, 6 met in part and 2 not met to **17 met, 6 met
  in part, none not met**:
  - **line 6, "Shortened URL detection": met,** by a public list of
    link-shortening services; a short link's destination is never looked
    up (hard boundary 2), and a service missing from the list isn't
    recognised;
  - **line 10, "Basic suspicious iframe analysis": met,** by the frame rule
    with the overlay rule's nearly transparent frames. Hidden frames aren't
    reported, as Lesson 11.2.5 §3 ("Large Hidden Iframes") found right, and
    nothing inside a frame is read.
- **Still open,** from `docs/integration-review.md`: F9's second half (no
  rule reads the button observations), F10 (a long reason cut at 300), F14
  (never tested in Chrome), F17 (the settings page is plain), F18 (the
  Allow rule reads neighbouring text) and F33 (a very large page can take
  longer to scan than the popup waits). F3, F7 and F32 are resolved, F9's
  frames are done, and F6, F12 and F13 are closed as accepted limits.

## 5. Hard boundaries

1. **Secrets:** no change; the leak test covers the new fields.
2. **Local-first:** no change. The shortener list is bundled; the extension
   fetches nothing.
3. **Permissions:** none added.
4. **Claims:** the release notes say what each change does, checked in
   Brave and never in Chrome, installed unpacked; and that lines 6 and 10
   are met with the limits above.

## 6. Testing

- The version test: `1.0.4`, with a control on `main`'s files.
- The whole suite on the release branch.
- §3's Brave pass.

## 7. Not in it

Pushing the branch or the tag, publishing, a store listing, the Chrome
pass, editing 1.0.0's checklist (a record of that release), and
`docs/how-websentinel-works.md`, an untracked walkthrough of 1.0.2 that
this decision doesn't touch.

## Build notes, 2026-11-27

- **The release steps, as §2:** the manifest says `1.0.4`, with the
  release fixture's step 2 and its test; `docs/release-1.0.4.md`; the
  README's version paragraph, its count of MVP lines (17 met, 6 in part),
  its "Not yet done" line (only the button observations are unread now),
  its known limitations (shortened links leave "Not checked"; a line on
  the public list joins), and its scope paragraph; `CLAUDE.md`.
- **Predictions,** hashed before the first run (SHA-256 beginning
  `1f5f1f3f`, 2026-11-27 17:28 UTC):
  - **with the change:** 1872 of 1872 pass, as predicted;
  - **positive control** (`main`'s whole tree, this branch's tests): exactly
    the version test failed (`main` says 1.0.3), as predicted.
- **No mutation checks:** the release changes one value, which the control
  shows the version test reads.
- **Not verified yet:** §3's short Brave pass; Chrome.

## Brave pass, 2026-11-27 (§3 A)

The maintainer, Brave, WebSentinel reloaded (screenshots):
- **Step 2:** the card read "WebSentinel 1.0.4", with no Errors button.
- **Step 4:** after Scan Page the popup showed "Highest severity: High",
  "Risk score: 65/100.", "Unusual link address" at High on 3 parts of the
  page and "Password or payment form sends to another site" at Medium on 1
  part, and no other finding. The page's own table read 153 parts, 11
  links, 4 buttons, 2 forms and 1 embedded frame.
- **Found, not as written:** step 4 says the popup says "Checked 153 parts
  of the page, including 11 links, 4 buttons, 2 forms and 1 embedded
  frame." The popup doesn't show that sentence: only the full report page
  does (`report/report.js`), since the popup became a summary on
  2026-10-06 (commit `40c5d52`), before the fixture was written. My
  prediction and Phase 46's steps repeated the fixture's words. Not an
  extension fault. The maintainer then scanned again and opened the full
  report: the popup again had no such sentence, and the full report page
  read "Checked 153 parts of the page, including 11 links, 4 buttons, 2
  forms and 1 embedded frame.", the predicted numbers, with the same
  65/100 and two findings. The fixture's wording isn't changed here.

As predicted otherwise. Release 1.0.4 is ready to tag.

**After the tag:** step 4's wording was fixed on its own branch
(`docs/phases.md`, Phase 46, "After the tag"); `v1.0.4` stays on the
commit the maintainer checked.
