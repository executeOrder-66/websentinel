# WebSentinel — The Chrome Pass (F14)

**Date:** 2026-12-02
**Status:** Accepted 2026-12-02 by the maintainer ("option a"): one Chrome
pass of the whole extension, one page per feature (§3 A). Last in decision
0034 §5's order ("F14, the Chrome pass, last, after a scope decision"),
after decision 0045.

**What's open.** Flag F14 in `docs/integration-review.md`: "Tested in
Brave only, never in Chrome (decision 0002 §1)." Decision 0002 targets
Chrome, and its amendment of 2026-09-29 made Brave the verification browser
because "The maintainer does not have Google Chrome installed". It says a
Brave pass "does not show the same in Chrome", that "No difference has been
observed; none has been ruled out", and that a pass in Chrome "becomes a
hard gate before any distribution beyond local/unpacked install".

**Why it needs a decision:** what the pass covers, who runs it, and what
it establishes are the maintainer's to choose. Decision 0016 §10 left the
Chrome pass out.

---

## 1. What's changed since decision 0002

- **Google Chrome 158.0.8127.89 is installed** on this machine
  (`/Applications/Google Chrome.app`, dated 2026-10-06).
- **Loading WebSentinel into it:**
  - **By hand:** chrome://extensions, Developer mode, Load unpacked, then
    the `extension` folder, as Chrome's "Hello World extension" tutorial
    describes.
  - **By a script:** Chrome no longer takes `--load-extension` in its own
    builds, from Chrome 137 (the Chromium extensions group's "PSA: Removing
    `--load-extension` flag in Chrome branded builds"). Its DevTools
    protocol has `Extensions.loadUnpacked`, marked experimental, which
    "Installs an unpacked extension from the filesystem similar to
    --load-extension CLI flags" (Chrome 158's own protocol description).
    **Measured 2026-12-02,** in throwaway profiles: it returned an
    extension ID over a debugging port, and over a pipe with
    `--enable-unsafe-extension-debugging`. With the pipe, WebSentinel's
    service worker (`background/service-worker.js`) was among the targets.
    So I can measure in headed Chrome as I have in Brave.

## 2. What the Brave checks covered, and where Chrome could differ

Every phase was checked in Brave. Those checking blocking, hiding and
pop-ups had Shields off, so WebSentinel's own blocking was the only
blocking (`docs/phases.md`, Phases 10 to 12 and 16).

**No difference between Brave and Chrome that touches WebSentinel is
known to me,** and I haven't checked Brave's documentation for one. A
Chrome pass is the same code in the browser it targets. Where the
browser's own behaviour enters what WebSentinel shows, so a difference
would show up:
- the notifications prompt, for `Notification.requestPermission()` and
  `pushManager.subscribe()` (measured in Brave, decision 0011 §9);
- whether a program-type download completes, since the download checks
  read only completed downloads (decision 0012). The download page already
  says to press Keep if Brave holds one;
- the side panel (decision 0026), the toolbar badge (decision 0005 §2), and
  the extension card: its Errors button and how it words the permissions.

These are places to look, not known differences.

## 3. The choice

- **A (recommended): one Chrome pass, of the whole extension, one page per
  feature.**
  - **The pages:** the release fixture's 13 steps, the whole extension as
    for 1.0.0, and five pages for what it leaves out:
    - `blocking-page.html`: the lists, element hiding, the popup's summary,
      the badge and the per-site switch;
    - `popup-page.html`: pop-up blocking;
    - `new-tab-page.html`: new tabs after a press;
    - `notification-page.html`: notification requests;
    - `download-page.html`: download checks, with the permission granted
      from settings.

    Then bbc.com and theguardian.com, scanned and inspected, as the Brave
    checks did.
  - **A checklist, `docs/chrome-pass.md`,** lists each page's steps with
    Chrome's names (chrome://extensions, chrome://newtab, a new Chrome
    profile), and leaves out the "turn Shields off" steps. No check page
    changes, so their tests don't either.
  - **First, me:** what a script can run, in headed Chrome 158 with a
    throwaway profile and the extension loaded through the protocol. That
    includes the scans, Inspect Mode, pop-ups, new tabs and the blocking
    summary, with predictions hashed before the first run. The browser's
    own prompts (notifications, the downloads permission) are left to the
    maintainer. I'll also scan decision 0038's 25 front pages in Chrome
    and in Brave, back to back, and list any difference in findings.
  - **Then, the maintainer:** the checklist by hand in Chrome, in a new
    profile, with screenshots, as the Brave checks were.
  - **A fault** gets its own flag, decision and branch, as in Brave.
  - **What it establishes:** WebSentinel 1.0.5, installed unpacked, works
    as in Brave in Chrome 158 on macOS, once. It doesn't cover other Chrome
    versions or systems, or the Web Store. Brave stays the verification
    browser for later phases (decision 0002 §1's amendment).
  - **After the pass:**
    - F14 is resolved;
    - the README's "Tested in Brave only, never in Chrome" becomes a line
      naming the Chrome pass, its version and its date;
    - decision 0002 gets a note that Chrome is now installed and was
      checked once;
    - the next release's notes say so.
- **B: every check page in Chrome,** all 21 with their steps, as each
  phase was checked in Brave. Most of what those pages add is rules
  already tested in Node, on the scan path A covers once. It would take
  the maintainer several times as long.
- **C: the release fixture only,** its 13 steps: the scan, Inspect Mode,
  the side panel, the dashboard, the reports and blocked sites. Blocking,
  hiding, pop-ups, new tabs, notifications and downloads would stay
  checked in Brave only.
- **D: no pass now,** F14 closed as an accepted limit. Decision 0002 makes
  Chrome a gate before distribution, and none is planned (§3,
  local/unpacked only).

## 4. Hard boundaries

No change to any of the four under A: no extension file, permission or
wording changes. The check pages name only this machine or reserved names
(decision 0018 §3). Chrome's own services, Safe Browsing among them, are
the browser's and not WebSentinel's, as Brave's are. The pass runs in a new
profile, not the maintainer's own.

## 5. Testing

- **The checklist:** each step traced to its page's own instructions.
- **My run:** predictions hashed before the first run; the 25-page
  comparison listed, page by page.
- **The maintainer's pass:** the checklist, with screenshots.

## 6. Not in it

- Changing the verification browser for later phases.
- Other Chrome channels or versions, Windows and Linux, and the Web Store
  (decision 0002 §3).
- Edge, Firefox, Safari (decision 0002 §1).
- A release for the pass alone. The next release's notes record it.

## Sources

- Decision 0002 §1 and its amendment; decision 0016 §10; decision 0034 §5.
- Chrome for Developers, "Hello World extension" (Get started),
  developer.chrome.com/docs/extensions/get-started/tutorial/hello-world:
  Load unpacked from chrome://extensions in Developer mode (from a search
  summary of the page; the page itself wasn't opened).
- Chromium extensions group, "PSA: Removing `--load-extension` flag in
  Chrome branded builds",
  groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY:
  from Chrome 137, not in Chrome's own builds; Chromium and Chrome for
  Testing keep it (from a search summary; the thread itself wasn't
  opened).
- Chrome 158's protocol description (`/json/protocol`), the Extensions
  domain, and the loading probe in the session's scratch space
  (`d0046/probe.mjs`, `protocol.json`).

## Build notes, 2026-12-02

- **The checklist,** `docs/chrome-pass.md`: the release page's 13 steps
  and the five feature pages, with Chrome's names, and two real sites. It
  marks what my run couldn't check "(by hand only)". No check page or
  extension file changed.
- **Predictions,** hashed before the first run on a check page (SHA-256
  beginning `6878e0a3`, 2026-12-02 08:31:31 UTC).
- **My run,** in headed Chrome 158.0.8127.89 on macOS. Each part ran in a
  throwaway profile, with WebSentinel 1.0.5 (this branch's `extension/`,
  the same as `main`'s) loaded through `Extensions.loadUnpacked`. Pages
  came from the maintainer's fixture server, only read. Presses and keys
  were sent as input events, which the browser treats as a person's, on
  the real popup and side panel. Everything below was as predicted:
  - **The release page** (R3 to R11, R13):
    - 153 parts;
    - High, 65/100, with the two findings, and the full report's "Checked
      153 parts ...";
    - the new tab page's "Couldn't reach this page ...";
    - the side panel opened, and gave the six Inspect results, with no
      word starting MARKER;
    - 0 navigations after the 9 hostile presses, then 1 after Esc;
    - the veil at High, 100/100;
    - the dashboard's 2 tabs, 2 scans, 15 inspected and 9 finding events
      (4, 4, 1);
    - the blocked site's warning page, with "Added ... to block list."
      and "Removed ... from block list.".
  - **The blocking page** (B1, B4): the two listed files blocked, the
    controls loaded, boxes 1 and 2 hidden and box 3 shown. With the
    switch off, everything loaded and shown; with it on, back again.
  - **The pop-up page** (U1, U2, U4): each case opened a tab; the six
    listed ones were closed and the other three stayed. "Closed 6 tabs this
    page opened ...". The scan gave "New tab opened right after a click",
    Medium, with "WebSentinel closed that tab ...".
  - **The new-tab page** (N1 to N3): 17 presses, each with its expected
    finding (Medium 3, Low 1, none 13). The forged case's tab wasn't
    opened, which the case allows.
  - **The notification page** (T1 to T4), with notifications blocked for
    the site:
    - the page that asks as it loads: Low, 1 request, "before any click";
    - the 7 press cases: their scans' levels and counts, the pages'
      answers ("denied", the push case "NotAllowedError", "callback:
      denied", "denied (×20)"), and their Inspect results;
    - the 24 wording cases: 12 Low and 12 with no finding.
  - **The 25 front pages** (F1), each scanned in Chrome and in Brave
    1.98.62, back to back:
    - 23 gave the same kinds of finding at the same levels;
    - **reddit.com:** Chrome was served "Reddit - Prove your humanity" (6
      links), Brave the front page;
    - **techcrunch.com:** Chrome's copy of the page has a "Contact
      support" link to `forms.gle`, a short link, and Brave's has none.

    So each difference came with a different page. Five pages first
    timed out in both browsers after Brave stalled on aljazeera.com; they
    were scanned again in a second run.
- **What my run couldn't read:**
  - **The popup's blocked count:** "WebSentinel couldn't count what was
    blocked on this page." The popup was opened from the worker
    (`chrome.action.openPopup()`), which doesn't grant `activeTab`, so
    `getMatchedRules()` refused: "The extension must have the
    declarativeNetRequestFeedback permission or have activeTab granted for
    the specified tab ID in order to call this function." Brave said the
    same with the same script. A click on the toolbar button grants it, as
    Brave's Phase 12 check found.
  - **The badge:** Chrome's action reference says `getBadgeText()` returns
    "a placeholder text" while the action count is shown, without
    `declarativeNetRequestFeedback`.
  - **Left to the maintainer as well:**
    - the extension card;
    - the reports;
    - the real notifications prompt;
    - the download checks, whose permission is the browser's prompt;
    - the context-menu press;
    - restarts.
- **Faults in my script, found and fixed during the run:**
  - **The aim point:** the script aimed at the middle of an element's
    whole box. For a link on two lines, that's between them, so the press
    landed on the table cell. The pop-up page's `_blank` link case opened
    nothing, and the first run said "Closed 5 tabs". Aimed at the first
    line, every case opened its tab, in Chrome and in Brave. The release
    page ran before the fix; its results were as predicted.
  - **The popup after a pop-up window:** opening the popup timed out after
    the window case. It's now opened in the normal window, with a
    3-second limit.
- **One folder for both browsers:** each browser rewrote
  `extension/_metadata/` (the lists' index) when it loaded a scratch copy:
  Brave, then Chrome, then Brave again on its own profile. Blocking
  worked in each. So the checklist loads the repository's own folder.
- **Hiding just after a restart:** after a Chrome restart in my script,
  which loads the extension again, a page loaded 3 seconds in showed boxes
  1 and 2, and one loaded 6 seconds in hid them. Both times the worker had
  its two hiding stylesheets registered. This wasn't separated from my
  script's extra load. The checklist adds the check after a restart.
- **Not verified yet:** the maintainer's pass.

## Chrome pass, 2026-12-07

By the maintainer, in Google Chrome 158 on macOS, in a new profile,
following `docs/chrome-pass.md`, from screenshots. The installed app read
158.0.8127.108 that day; my run on 2026-12-02 was on 158.0.8127.89, and the
version Chrome showed during the pass wasn't sent.

- **Which build:**
  - **The release page (§2)** ran with the repository's `extension`
    folder. That folder then held another session's uncommitted work for a
    decision 0047: a file check, with a "Check a file" button in the popup
    and the dashboard, a new page, labels used only there, and one helper
    moved. None of it reaches the release page's steps.
  - **From §3 on,** the clean 1.0.5 (commit `5afb83a`, a separate
    worktree), loaded after the first was removed.
- **§1:**
  - the card read WebSentinel 1.0.5, with no Errors button;
  - Details: Permissions "Block content on any page"; Site access "Allow
    this extension to read and change all your data on websites you visit:
    On all sites"; "Allow access to file URLs" and "Collect errors" on.
- **§2, the release page,** as written:
  - **The scan:** High, 65/100 and the two findings, and the full
    report's "Checked 153 parts ...". The toolbar popup said "No requests
    on this page matched the filter lists.": a popup opened by a click can
    count, where my script's couldn't.
  - **chrome://newtab:** "Couldn't reach this page ...".
  - **Inspect Mode:** the side panel opened, with the six Inspect results
    and no word starting MARKER in the panel.
  - **The hostile links:** all 9 presses kept navigations at 0, then Esc
    and a click made it 1.
  - **The veil:** High, 100/100.
  - **The reports:** the nine report files held no word starting MARKER
    and no `http://` address.
  - **The blocked site:** the warning page, then "Removed
    blocked-release.localhost from block list.".
  - **One count differs:** the dashboard read 13 elements inspected, where
    15 was predicted.
    - The Tab Activity Report shows which presses: 5 inspections of the
      hostile links (all "This same site") for the 9 presses made, plus a
      second form field and the page body.
    - WebSentinel records each press. My script in Chrome recorded 9 of 9
      presses 100 ms apart, and 18 of 18 with pairs 60 ms apart. The
      maintainer's three presses on "Stops the click" gave 3 of 3 on the
      clean copy.
    - The gap isn't explained, and no fault was found.
- **§3, blocking:**
  - "Blocked 2 requests on this page: 1 matching EasyList (ads) rule and 1
    matching EasyPrivacy (trackers) rule. ...", the badge at 2, and the
    boxes as the page says;
  - with the switch off, everything loaded and was shown, and the badge
    went;
  - after a Chrome restart, boxes 1 and 2 were hidden. My script's late
    hiding after a restart came from its own extra load.
- **§4, pop-ups:**
  - six tabs closed and three stayed open;
  - "Closed 6 tabs this page opened: their addresses are on EasyList's
    pop-up list.", with the badge at 6;
  - the scan's Medium "New tab opened right after a click", with
    "WebSentinel closed that tab: its address is on EasyList's pop-up
    list.";
  - the switch and the restart passed.
- **§5:** "Open link in new tab" from the menu gave no new-tab finding.
- **§6, notifications:**
  - every case as the table says (1 + 7 + 24), the answers included;
  - Chrome's prompt, "http://localhost:8000 wants to Show notifications",
    with Block and Allow. By the maintainer's account, the push
    subscription brought up the same prompt;
  - once allowed, "This site already has permission to show you
    notifications.". Set back to Ask afterwards.
- **§7, downloads:**
  - Chrome's prompt read '"WebSentinel" has requested additional
    permissions. It could: Manage your downloads', and settings showed
    "On" in the green pill;
  - the four cases were as the table says, and Chrome held none of the
    downloads;
  - the page's scan said "Seen for 2 downloads";
  - the two-tabs, deleted-file, restart and turning-off checks passed.
  - **The page's step 3 is stale:** it expects "On. No downloads have
    finished since the browser started.", but the popup says "On. No
    download has been checked since the browser or WebSentinel last
    started, or the checks were turned on.". That line changed in commit
    `04e1c1e`. It's a check-page line, to be fixed with the page.
  - **A fault, F39:** the settings page says "Brave will ask ..." in
    Chrome. The maintainer chose a neutral wording, to be built under its
    own decision.
- **§8:**
  - bbc.com and theguardian.com scanned 0/100, with 23 and 18 requests
    blocked. The Guardian's badge read 21, ahead of its summary, as in
    Brave's Phase 12. Their inspections were as expected.
  - **The maintainer added miruro.to:** with blocking on, 0/100; with it
    off, "Invisible layer may catch your clicks", High, 40/100. Inspect
    showed the layer: 1,050 by 699 at (0, 0), drawing nothing, over 20
    links, 14 buttons and 2 form fields.

**F14 is resolved:** WebSentinel 1.0.5, installed unpacked, works in Chrome
158 on macOS as in Brave, once. The pass found one fault (F39) and one stale
check-page line.

**The scratch space** was cleared between the build and the pass: my run's
scripts, the predictions file and the result files are gone. These notes and
the build notes keep the predictions' hash and every result. The driver was
written again for the press test.

## After the pass, 2026-12-09: an Errors button (F41)

- **What the maintainer found:** in Chrome, WebSentinel's card showed an
  Errors button. It was on the clean 1.0.5 copy the pass loaded from §3 on.
- **The error:** "Unchecked runtime.lastError: The page keeping the
  extension port is moved into back/forward cache, so the message channel
  is closed.", from `inspect/side-panel.html`.
- **When it happened can't be dated.** The pass looked for the button only
  in §1, so it may have come during the pass or after it.
- **It's flag F41.** When a tab leaves a page while Inspect Mode is on, the
  browser closes the side panel's port with that error. The panel didn't
  read it. Measured, it's a race that Chrome showed in 2 runs of 4.
- **The pass's results stand.** The panel closed and Inspect Mode stopped
  as designed. The error shows only on the extensions page.
- **What changed:** decision 0052 has the panel read the error.
  `docs/chrome-pass.md` now ends by looking for the button (§9).
