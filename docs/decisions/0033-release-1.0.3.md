# WebSentinel — Release 1.0.3

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("approved, go with A"):
a short Brave pass of what changed before the tag (§3 A).

**What it is.** Version 1.0.2 was tagged on 2026-11-26 (`v1.0.2`,
`docs/release-1.0.2.md`). Since then two decisions have changed the
extension, each built on its own branch, checked in Brave and merged. The
manifest still says 1.0.2. As with 1.0.2 (decision 0029), a release gives
that state a version number, a record of what changed, and a tag; Lesson
10.18.3 §4 ("The Git Tag"): a later change gets a new tag, never a moved
one.

**Why it needs a decision:** it changes the manifest's version.

---

## 1. What's in 1.0.3

| Decision | What changes for the person | Brave check |
| --- | --- | --- |
| 0031 (F4) | "Unusual link address" now reports a link whose address puts a user name, or a name and password, before its site (`https://bank.example@other.example/`), at Medium, naming only the site after the "@" | 2026-11-26 |
| 0032 (F30) | A new finding, "Form lets the new tab redirect this page" (Low), for a form that sends to another site in a new tab with `rel="opener"` or in a named window without `rel="noopener"`; and a link or form aimed at a frame on the same page is no longer reported as opening a window | 2026-11-27 |

**Permissions:** none added. Nothing is sent anywhere, as before.

**Tests:** 1770 pass on `main` (1702 at 1.0.2).

**The leak check needs nothing new.** The release fixture's test that a
scan's observations hold no marker but the `javascript:` link's code
(`tests/release-fixture.test.js`) reads every field a scan records,
decision 0032's `rel` and `submissionTargets` included, and passes:
a submission's address is stored without its user name, query or
fragment, as a form's always was. Decision 0031 shows no name or
password in any reason, which the same file's report checks cover through
the fixture's "Address with secrets" link.

## 2. The release steps, as 1.0.2's

- **The version:** the manifest's `version` moves from `1.0.2` to `1.0.3`;
  the release fixture's step 2 ("The card reads WebSentinel 1.0.2") and
  its test follow.
- **`docs/release-1.0.3.md`:** what changed since 1.0.2 (§1), the MVP
  checklist and what's still open (§4).
- **The README's version paragraph** and `CLAUDE.md` name 1.0.3.
- **The tag:** after the maintainer approves the merge, an annotated tag
  `v1.0.3` on the merge commit, made locally. `v1.0.0` to `v1.0.2` aren't
  moved. Pushing and publishing stay out (decision 0016 §10).

## 3. The Brave pass before the tag, the maintainer's choice

The release fixture's whole pass ran on 2026-11-26, for 1.0.2. Since then
decision 0031 changed three of its predictions: step 4's count for
"Unusual link address" (2 parts to 3), step 7's line for "Address with
secrets" (no finding to the finding at Medium), and step 11's finding
events (8 to 9). Decision 0031's own Brave check confirmed step 4 (3
parts, 65/100). Decision 0032 changes none of the fixture's predictions:
its forms name no target.

- **A (recommended): a short pass of what changed:** step 2 (the card reads
  WebSentinel 1.0.3, no Errors button), and step 7's press on "Address with
  secrets" (the finding at Medium, `other.example/p`, no word starting
  `MARKER`). Step 11's count rests on pressing exactly what steps 7 and 8
  say, which the 1.0.2 pass didn't (it made more presses); the Node test
  checks its 9;
- **B: the whole pass again,** in a new profile, all thirteen steps;
- **C: none:** tag on each decision's own check. Step 2's version line
  would then be unchecked in Brave.

## 4. The MVP checklist and what's still open

- **The checklist** (`docs/release-1.0.0.md` §3) keeps its count: 15 met,
  6 met in part, 2 not met. Line 7 ("Basic suspicious URL heuristics")
  gains the name before a site, which Lesson 12.3.1 §6 ("Evasion: Forms
  the Signals Do Not See") lists as "Misleading URL syntax" that no
  detector read. Line 5 ("New-tab indicators") gains forms, and stays met
  in part: a plain new-tab link isn't flagged, by design.
- **Still open,** from `docs/integration-review.md`: F3 (no cap on tabs or
  on a scan record), F6 (a page can tell Inspect Mode is on), F7 (two
  failure paths never tried in a browser), F9 (no rule reads the button or
  frame observations), F10 (a long reason cut at 300), F12 (pop-ups closed
  after they open), F13 (same-tab navigations not paired with presses),
  F14 (never tested in Chrome), F17 (the settings page is plain), F18 (the
  Allow rule reads neighbouring text). F4 and F30 are resolved.

## 5. Hard boundaries

1. **Secrets:** no change; §1's leak check covers the new fields.
2. **Local-first:** no change.
3. **Permissions:** none added.
4. **Claims:** the release notes say what each change does, checked in
   Brave and never in Chrome, installed unpacked.

## 6. Testing

- The version test: `1.0.3`, in a form Chrome accepts (its existing
  checks), with a control on `main`'s files.
- The whole suite on the release branch.
- §3's Brave pass.

## 7. Not in it

Pushing the branch or the tag, publishing, a store listing, the Chrome
pass, and `docs/how-websentinel-works.md`, an untracked walkthrough of
1.0.2 that this decision doesn't touch.

## Build notes, 2026-11-27

- **The release steps, as §2:** the manifest says `1.0.3`, with the
  release fixture's step 2 and its test; `docs/release-1.0.3.md`; the
  README's version paragraph and `CLAUDE.md`.
- **Predictions,** hashed with the test file and the fixture page (SHA-256
  of the predictions beginning `761f8a7e`, 2026-11-26 19:37:37 UTC, which
  was 2026-11-27 on this machine's clock zone):
  - **with the change:** 1770 of 1770 pass, as predicted;
  - **positive control:** on `main`'s files exactly the version test
    failed (`main` says 1.0.2), as predicted.
- **No mutation checks:** the release changes one value, which the control
  shows the version test reads.
- **Not verified yet:** §3's short Brave pass; Chrome.

## Brave pass, 2026-11-27 (§3 A)

The maintainer, Brave, WebSentinel reloaded (screenshots):
- **Step 2:** the card read "WebSentinel 1.0.3", with no Errors button.
- **Step 7, "Address with secrets":** the side panel showed `<a>` "Address
  with secrets", "Unusual link address" at Medium with the one reason
  "The address has a user name or password before the site's name, ending
  in "@". The link goes to other.example, not to whatever comes before the
  "@".", "A different site", `other.example/p`, and the notes about the
  left-out query and the user name or password. No word starting `MARKER`
  appeared in the panel. The page's table read 153 parts, 3 elements added
  (`websentinel-frame-shield`, `websentinel-inspect-highlight`), 0
  readable and "no".

As predicted. Release 1.0.3 is ready to tag.
