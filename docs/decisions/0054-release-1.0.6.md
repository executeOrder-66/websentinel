# WebSentinel — Release 1.0.6

**Date:** 2026-12-12
**Status:** Accepted 2026-12-12 ("approve", taken as A for both choices,
§6). Built the same day (Build notes, below). The short Brave pass (§4 A)
passed on 2026-12-14. Release 1.0.6 is ready to tag.

**What it is.** Version 1.0.5 was tagged on 2026-12-01 (`v1.0.5`,
`docs/release-1.0.5.md`). Since then:
- **Nine decisions** have been merged into `main`, 0045 to 0053. Seven
  change the extension, each built on its own branch and checked in Brave.
  Two (0045 and 0046) are documents and checklists only.
- **One check page** has had its wording fixed.

The manifest still says 1.0.5.

As with 1.0.5 (decision 0044), a release gives that state a version
number, a record of what changed, and a tag. A later change gets a new tag,
never a moved one (Lesson 10.18.3 §4, "The Git Tag").

**Why it needs a decision:** it changes the manifest's version, and its
notes carry decision 0053 §3.3's advice.

---

## 1. What's in 1.0.6

| Decision | What changes for the person | Brave check |
| --- | --- | --- |
| 0047 (F36) | **The file check:** a "Check a file" page, reached from the popup or the dashboard. The person chooses or drops one file, which is read on this computer only. It compares how the file starts with its name, lists an archive's files without unpacking them, and notes passwords and Office macros. It shows a SHA-256 fingerprint the person can search on VirusTotal themselves. Nothing is sent or kept, and no permission is added | 2026-12-07, and 2026-12-08 for §4.3a |
| 0048 (F37) | More kinds the file check recognises: disk images, macOS packages, Java programs, scripts, more archives, audio, video and images. More risky and data file names | 2026-12-08 |
| 0049 (F37, F38) | A ZIP hidden after a file's own data is listed, with a Low finding when the file starts as data. Mac disk images, VHDs, Android apps and more media are recognised. "File doesn't match its name" says which part of the file it read | 2026-12-08 |
| 0050 (F39) | The settings page's download sentence names no browser: "Turning this on asks your browser to let WebSentinel "Manage your downloads". Your browser may ask you to allow it." | 2026-12-09 |
| 0051 (F40) | **The popup:** one Settings button beside "Open dashboard"; download checks turned on and off in the popup too; "Reloading the page…" goes once the page has reloaded | 2026-12-12 |
| 0052 (F41) | No "Errors" on the extensions page after leaving a page while inspecting | 2026-12-12, and Chrome |
| 0053 (F35) | **A blocked address's user name and password** are left out of the warning page's address, so they no longer reach the browser's history. The page says it left them out, and "Open it once" opens the site without them | 2026-12-12 |

**Documents and checklists only:**
- **0045:** F18 closed as an accepted limit (the Allow rule's reach).
- **0046:** the Chrome pass (F14), in Chrome 158 on macOS.
- **The release page's step 13** points at the popup's Settings button.

**Permissions:** none added. The manifest is unchanged since `v1.0.5` but
for its version. Nothing is sent anywhere, as before.

**Tests:** 2,026 pass on `main`, against 1,889 at 1.0.5.

**The release page's predictions** change only as decision 0052 changed
them:
- a closing step 14, which looks for an Errors button;
- 156 parts of the page, and 159 with `?veil`, where it was 153 and 156.

Its scan, findings and reports don't change.

## 2. The release steps, as 1.0.5's

- **The version:** the manifest's `version` moves from `1.0.5` to `1.0.6`.
  The release page's step 2 ("The card reads WebSentinel 1.0.5") and its
  test follow.
- **`docs/release-1.0.6.md`:**
  - what changed since 1.0.5 (§1);
  - decision 0053 §3.3's advice (§3);
  - the MVP checklist and what's still open (§5).
- **The README's version paragraph** names 1.0.6. Its known limitations
  already cover the file check.
- **CLAUDE.md** gets the release's item.
- **The tag:** after the maintainer approves the merge, an annotated tag
  `v1.0.6` on the merge commit, made locally. `v1.0.0` to `v1.0.5` aren't
  moved. `main` and the tag go to GitHub only when the maintainer asks.

## 3. Rows already in history (decision 0053 §3.3)

Decision 0053 chose to say in the next release's notes how to find and
delete history rows that WebSentinel's old redirect left. Its Brave check
found that an entry's title can change after "Open it once", so the advice
searches the address, not the title.

The release notes say, under "What changed":

> **If you opened a blocked site's address that had a user name and
> password in it** (`http://name:password@site/`) with WebSentinel 1.0.5
> or earlier, your browser's history may still hold them, in a WebSentinel
> entry. Search your history for `warning.html` and delete the entries you
> don't want kept. Brave's history search finds them by their address.
> Chrome's wasn't checked.

- **"Or earlier":** blocked sites came with 1.0.0 (decision 0010). The old
  redirect was in every release since.
- **"May":** only addresses that had a user name and password left one.

## 4. The Brave pass before the tag, the maintainer's choice

Each decision had its own Brave check. The release page touches four of
them:
- its popup (0051);
- Inspect Mode (0052);
- the blocked site, reached through the popup's Settings button (0051) and
  shown on the warning page (0053's wording appears only for an address
  with a user name and password, which the release page doesn't have);
- its closing step (0052).

The file check isn't on the release page.

- **A (recommended): a short pass,** with WebSentinel reloaded:
  - **step 2:** the card reads WebSentinel 1.0.6, with no Errors button;
  - **step 4:** Scan Page gives High, 65/100 and the two findings, and the
    full report page says "Checked 156 parts …";
  - **step 7:** "Inspect an element" opens the side panel, and Sign in's
    result;
  - **step 13:** the blocked site, added through the popup's Settings
    button, and the warning page;
  - **step 14:** no Errors button at the end;
  - **the file check:** one file from the file check page, as its table
    says.
- **B: the whole pass again,** in a new profile: all fourteen steps, and
  the file check page.
- **C: none:** tag on each decision's own check.

## 5. The MVP checklist and what's still open

- **The checklist keeps its count:** 17 met, 6 met in part, none not met,
  as at 1.0.5. The file check adds to line 20 ("Basic suspicious download
  awareness"), which was already met.
- **Still open,** from `docs/integration-review.md`: F34 (no incident
  report; MVP line 22 met in part).
- **Resolved or closed since 1.0.5:** F14, F18, F35 to F41.

## 6. The maintainer's choices

- **6a, the Brave pass:** A (recommended), B or C (§4).
- **6b, the history advice:** **A (recommended):** the wording in §3;
  **B:** different wording, given by the maintainer.

## 7. Hard boundaries

1. **Secrets:** the notes tell people how to remove what the old redirect
   left (§3).
2. **Local-first:** no change.
3. **Permissions:** none added.
4. **Claims:**
   - the notes say what each change does, checked in Brave, and once in
     Chrome 158 on macOS, installed unpacked;
   - the history advice says "may", and names the browser it was checked
     in.

## 8. Testing

- **The version test:** `1.0.6`, with a positive control: `main`'s files
  with this branch's tests, where exactly the version test should fail.
- **The whole suite** on the release branch.
- **§4's Brave pass.**

## 9. Not in it

- **Pushing,** unless the maintainer asks; publishing; a store listing.
- **Another Chrome pass.** `docs/chrome-pass.md` keeps the version it
  checked, 1.0.5.
- **The untracked files:** `docs/how-websentinel-works.md`,
  `docs/how-websentinel-works-unwrapped.md` and `presentation/`, which this
  decision doesn't touch.

## Sources

- Decisions 0044 to 0053, and `docs/release-1.0.5.md`.
- `git log --merges v1.0.5..main` and `git diff v1.0.5 main -- extension`,
  read 2026-12-12: 32 extension files changed, and the manifest unchanged.
- Lesson 10.18.3 §4 ("The Git Tag"), as cited by decision 0044.

## Build notes, 2026-12-12

- **The release steps, as §2:**
  - the manifest says `1.0.6`, with the release page's step 2 and its
    test;
  - `docs/release-1.0.6.md`, with §3's advice as worded;
  - the README's version paragraph;
  - CLAUDE.md's item 61, and Phase 61 in `docs/phases.md`.
- **Predictions** were hashed before the first run (SHA-256 beginning
  `4632c283f5239361`, 2026-12-12 12:22 UTC). Both held:
  - **with the change:** 2,026 of 2,026 pass;
  - **positive control** (`main`'s whole tree, this branch's tests): exactly
    the version test failed, since `main` says 1.0.5.
- **No mutation checks:** the release changes one value, and the control
  shows the version test reads it.
- **Not verified yet:** §4's short Brave pass.

## Brave pass, 2026-12-14 (§4 A)

The maintainer, in Brave, from screenshots. The card's ID,
`oojnfcppmolncgpoigfhaikpldfilogd`, is this branch's `extension` folder,
and the pages were served from this branch.
- **Step 2:** the card read "WebSentinel 1.0.6", with no Errors button.
- **Step 4:**
  - the page's own table read 156 parts of the page, 11 links, 4 buttons,
    2 forms and 1 embedded frame;
  - the popup, with Settings beside "Open dashboard", showed "Highest
    severity: High", "Risk score: 65/100.", "Unusual link address" at
    High on 3 parts and "Password or payment form sends to another site"
    at Medium on 1 part;
  - the full report page read "Checked 156 parts of the page, including 11
    links, 4 buttons, 2 forms and 1 embedded frame.", with the same
    findings and reasons.
- **Step 7:**
  - the side panel opened beside the page;
  - Sign in gave "Password or payment form sends to another site", at
    Medium, with its destination `127.0.0.1:8000/collect`;
  - the page's table read 3 elements added, with the classes
    `websentinel-frame-shield` and `websentinel-inspect-highlight`. It read
    0 added elements whose inside the page can read, and "no" for the
    panel's words in the page's text.
- **Step 13:**
  - the settings page said "Added blocked-release.localhost to block list."
    and showed the site on its red row;
  - "Blocked site" opened the warning page for `blocked-release.localhost`
    (`http:`, port 8000), with its three buttons and Open settings.
- **The file check,** the first case:
  - `invoice.pdf`, 2.0 KB, "It starts the way a Windows program does.";
  - "File doesn't match its name", at Medium, ending "WebSentinel read the
    file's first bytes. It didn't run the file or check what it does.";
  - the fingerprint
    `ce79d9b90efb160aafa68e2073c2159cbb42fe5c160a1c8b1b4799ecb88d8ab0`,
    equal to the SHA-256 of the 2,048 bytes the check page's case builds.
- **The popup's Downloads section,** with the checks on, counted the saved
  file and found no mismatch. That's as designed: download checks compare
  names and addresses, and the name and address both end ".pdf". Reading
  the file's bytes is the file check's job.
- **Step 14:** the card read 1.0.6, with no Errors button.
- **Added afterwards by the maintainer:**
  - the settings page was opened from the popup's Settings button;
  - removing the site said "Removed blocked-release.localhost from block
    list.", and the list read "No sites yet." (screenshot).

As predicted. Release 1.0.6 is ready to tag.
