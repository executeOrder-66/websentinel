# WebSentinel — The Popup's Settings Button, Download Switch and Reload Line (F40)

**Date:** 2026-12-09
**Status:** Accepted 2026-12-09 by the maintainer ("approve"), taken as
§6's recommended choices, A for all three. §3.2's check with the
maintainer passed the same day: Allow granted the permission after the
popup had closed (§2.1). Built and measured in headed Brave the same day
(Build notes, below). Brave-checked by the maintainer 2026-12-12, all
checks passing (Brave check, below).

**What's open.** Three things from the maintainer's Brave check of decision
0050, 2026-12-09:
- **Flag F40:** after the popup's "Turn off for this site" or "Turn on for
  this site", the page reloads, but "Reloading the page…" stays until the
  popup is closed and opened again.
- **The download switch:** "why does the Settings button disappear when
  download checking is on? why not just keep an On/Off button in the popup
  itself, while also retaining it in the settings?"
- **One Settings button:** the "Manage" button in the Blocked sites section
  "should be removed and replaced with a common Settings button", which
  also replaces the Downloads section's Settings button.

The maintainer asked: "Draft and commit with that in mind".

**Why it needs a decision:**
- **It changes the popup's controls and wording** (decision 0008).
- **It moves a permission request into the popup.** Decision 0012 §4 kept
  it out, because a prompt takes focus and a popup closes when it loses
  focus.
- **It fixes F40.**

---

## 1. What the popup does today

- **Blocked sites:** the count, "Block <site>" with Undo, and **Manage**,
  which opens the settings page.
- **Downloads:**
  - **off:** "Off. Turn it on in settings to check each finished
    download's file type.", with **Settings** and Check a file;
  - **on:** the count line and any findings, with Check a file only.
    Decision 0012 §5's table gave the Settings button to "Off" alone, and
    gave no reason to hide it when on. Once the checks are on, the popup
    shows no way back to the switch.
- **Manage and Settings open the same page** (`chrome.runtime.openOptionsPage()`).
- **Ad and tracker blocking:** after a switch, the worker reloads the tab
  and the panel says "Reloading the page…" (decision 0005 §2's build note,
  2026-10-17). The panel draws once, when the worker answers. Nothing tells
  it the reload finished, so the line stays. The count of blocked requests
  stays hidden with it (F40).

---

## 2. What was read and measured, 2026-12-09

### 2.1 A permission request from the popup

**Measured** in a throwaway headed Brave 1.98.62:
- the popup opened with `chrome.action.openPopup()`;
- a request for "downloads" made from it, as from a press, closed the
  popup 315 ms later. No answer reached the popup.

**Not measured:** whether the browser keeps its prompt after the popup
closes, and grants the permission when the person presses Allow. No script
can press Allow.

**Checked with the maintainer, 2026-12-09,** before building (§3.2), in a
throwaway headed Brave 1.98.62 with a new profile. The request was made
from the popup, as from a press, and a script asked the worker every half
second whether "downloads" was granted. Predictions hashed first
(`fbcd480e1ce23b1e`). All five held:
- **The popup closed** 813 ms after the request (first run) and 821 ms
  (second), and no answer reached it.
- **The prompt stayed** after the popup closed. In the first run the
  maintainer saw it and didn't press Allow, and nothing was granted in 5
  minutes.
- **In the second, they pressed Allow:** the permission was granted 3,337
  ms after the request.
- **The popup, opened again,** said "On. No download has been checked
  since the browser or WebSentinel last started, or the checks were turned
  on."

So A stands: the popup makes the request itself.

### 2.2 No prompt after a turn-off

Decision 0050 §2.2, confirmed in the maintainer's Brave: after
`permissions.remove()`, the browser grants "downloads" again without a
prompt. So a turn-on from the popup after a turn-off should be answered at
once, with the popup still open.

### 2.3 Knowing when a reload has finished

- **`chrome.tabs.onUpdated`** gives a tab's loading status, "loading" or
  "complete", in `changeInfo.status`.
- **The "tabs" permission** covers only "four sensitive properties":
  `url`, `pendingUrl`, `title` and `favIconUrl` (Chrome for Developers,
  `chrome.tabs`, last updated 2026-11-09). A tab's id and status need no
  permission.

---

## 3. The change

### 3.1 One Settings button (6a)

**A (recommended):** a **Settings** button beside "Open dashboard", on the
same row, opening the settings page.
- **Removed:** Blocked sites' "Manage" and the Downloads section's
  "Settings".
- **The private-window line** becomes "Sites can't be added from a private
  window here. Settings can add one."
- **The blocked-sites test page** says "Settings" where it says "Manage".

### 3.2 Download checks in the popup (6b)

**A (recommended):** the popup gets the switch, and the settings page keeps
its own.
- **Off:** "Off. Turn it on to check each finished download's file type.
  Your browser may ask you to allow it.", with **Turn on download checks**
  and Check a file.
- **On:** the count line and findings as now, with **Turn off download
  checks** and Check a file.
- **Turning off:** `permissions.remove()`. The line then says "Off", and
  the worker clears what it kept, as it does from the settings page.
- **Turning on:** `permissions.request()`, inside the press.
  - **With no prompt,** after a turn-off: the popup shows "On" at once.
  - **With a prompt,** the first time or after a refusal: the popup closes
    (§2.1). The person answers the browser, and the popup shows the state
    when opened again.

**Before building,** a check with the maintainer: I open a throwaway Brave
and request from its popup, and the maintainer presses Allow. If the
permission is granted, A stands. If it's lost when the popup closes, the
popup's "Turn on download checks" opens the settings page instead, as in
B, and the build notes say so.

### 3.3 The reload line (6c, F40)

**A (recommended):** after a switch, the popup waits for its tab to finish
loading, then asks the worker for the state again.
- **The line goes,** and the count of blocked requests for the new page
  load shows.
- **The order doesn't matter:** whichever comes last, the worker's answer
  or the finished load, triggers the new question.
- **When the reload failed,** "Reload the page for this to take effect."
  stays until the person reloads. That load clears it the same way.
- **The popup reads its tab's id and status only.** It never reads the
  address.

### 3.4 What doesn't change

- **Permissions:** `downloads` stays optional and asked for only on a
  press; no "tabs".
- **The settings page,** its switch and its sentence (decision 0050).
- **Ad blocking's per-site switch** and the dashboard.

---

## 4. Hard boundaries

1. **Secrets:** nothing typed is read.
2. **Local-first:** nothing is sent.
3. **Permissions:** none added. The popup reads its tab's id and loading
   status, which need none.
4. **Claims:** the new line names no browser, and says the browser "may"
   ask (decision 0050).

---

## 5. Testing

- **Node:**
  - one Settings button, opening the settings page; no "Manage", no
    Downloads "Settings";
  - the Downloads section's two buttons, each state's line, and a refusal;
  - the reload line cleared on a finished load, in both orders, and kept
    when the reload failed;
  - the private-window line;
  - `tests/browser-names.test.js` still passing.
- **Headed Brave,** predictions hashed first:
  - the reload line clearing on `blocking-page.html`;
  - the popup's switch off and on again after a first grant.
- **The maintainer's Brave check:**
  - the Settings button;
  - the first turn-on from the popup in a new profile;
  - the reload line after a switch, off and on.

---

## 6. The maintainer's choices

- **6a, one Settings button:**
  - **A (recommended): beside "Open dashboard",** at the top, where it's
    seen without scrolling;
  - **B: at the popup's end,** after Downloads.
- **6b, download checks in the popup:**
  - **A (recommended): both buttons in the popup,** the request made
    there, after the check in §3.2;
  - **B: "Turn off" in the popup,** and "Turn on" opening the settings
    page;
  - **C: as today,** with only the common Settings button.
- **6c, the reload line (F40):**
  - **A (recommended): cleared when the tab finishes loading,** with the
    new count;
  - **B: the popup closes itself after a switch.** Nothing stale stays,
    but the person reopens it to see the result.

---

## 7. Not in it

- **Settings for ad blocking,** such as a list of the sites where it's
  off.
- **Other settings in the popup,** such as adding blocked sites there.
- **The dashboard.**

---

## Build notes, 2026-12-09

**What was built:**
- **One Settings button** (`popup/settings-button.js`), beside "Open
  dashboard" in a row of two (`.popup-pages`), opening the settings page.
  Blocked sites' "Manage" and the Downloads section's "Settings" are gone,
  and no other popup script opens the settings page. The private-window
  line says "Settings can add one."
- **The download switch, shared:** `downloads/download-switch.js` holds
  the permission, the call and the words for both the settings page and
  the popup. The settings page's behaviour doesn't change.
- **The popup's Downloads section:**
  - "Turn on download checks" or "Turn off download checks" beside Check a
    file, with a note under them for a refusal or a failed call;
  - after a switch it asks the worker again;
  - with no answer from the worker it shows no switch, since there's no
    state to switch from;
  - the Off line is §3.2's.
- **F40** (`popup/blocking-panel.js`): after a switch, the panel asks for
  the state again once the worker has answered and its tab has finished a
  load that started after the press, in either order. The panel gets its
  tab's id with `chrome.tabs.query({ active: true, currentWindow: true })`
  and reads `changeInfo.status` from `tabs.onUpdated`, nothing else.
  - **A failed reload:** the line waits for the person's own.
  - **A refused switch** isn't waited on.
  - **Two presses:** a later press's wait isn't ended by an earlier
    press's answer.
- **The count after the reload still has `activeTab`.** Chromium's
  `extensions/browser/permissions/active_tab_permission_granter.cc` (main
  branch) returns before clearing the grant on a same-origin navigation:
  "ActiveTab permissions persist across same-origin navigations on
  standard web origins". A reload is one.
- **The test pages:**
  - the download page turns the checks on and off from the popup, and
    quotes its Off line;
  - the blocked-sites page says "Settings";
  - the blocking page says the line goes once the page has reloaded.
    Before, it asked the person to reload, which the worker has done itself
    since 2026-10-17.

**Tests:** 2,015 pass, 20 more than before:
- **The Settings button:** it's the one, beside "Open dashboard", and it
  opens the settings page; no other popup script does.
- **The Downloads switch:**
  - the two buttons and each state's line;
  - the question after a switch;
  - a refusal, a failed call, a note cleared by the next press;
  - no switch without an answer;
  - the words shared with the settings page.
- **The reload line:**
  - in both orders;
  - only for the popup's own tab, after a "loading" since the press;
  - once per switch;
  - after a failed reload;
  - a refused switch;
  - two presses;
  - no `chrome.tabs`;
  - and the panel reads only `tab.id` and `changeInfo.status`.
- **The test pages' lines,** tied to the code.

**Mutation checks:** 24 single changes; the tests catch 24. They include:
- a "complete" with no "loading" ending the wait;
- asking before the answer, or before the load;
- any tab's load counting;
- reading the tab's address;
- an earlier press's refusal ending a later wait;
- no question after a download switch;
- the old Off line, and "will ask";
- "Manage" back, and Settings at the popup's end.

**Measured in headed Brave 1.98.62,** a copy of the check's profile (so
the permission had been granted once), its own server on port 9471.
Predictions hashed first (`b3757a8eef6ba4bb`, then `e743df9f02e5864c` for
the timeline run):
- **The layout:** "Open dashboard" and "Settings" on one row, 141 px each;
  "Turn off download checks" and "Check a file" on one row; no "Manage".
- **The download switch:**
  - turning off from the popup showed §3.2's Off line and "Turn on
    download checks", with the permission given back and the popup open;
  - turning on again showed "On. No download has been checked …" 111 ms
    after the press, with no prompt and the popup open.
- **The reload line,** four switches, each timed from the press:
  - **`blocking-page.html`:** the worker answered at 24 to 28 ms, and "Reloading the page…" showed. The tab started loading at 38 to 41 ms and finished at 60 to 61 ms. The panel asked again at once, and the line went at 61 to 64 ms.
  - **A page whose image took 1.5 seconds:** the line stayed until the load finished, at 1,549 to 1,560 ms, and went within 4 ms of it.
  - **The order:** in all four, the answer came before the load began, so the other order is covered in Node only.
  - **Each switch** asked one more question.
- **The Settings button** opened the settings page.
- **The popup:** no errors.

**Not measured:** the count after the reload. A popup opened by a script
isn't given `activeTab`, so the panel said "WebSentinel couldn't count what
was blocked on this page." both before the switch and after it. The
maintainer's Brave check, opening the popup from the toolbar, shows it.

---

## Brave check, 2026-12-12

By the maintainer, in Brave with this branch's extension loaded, from three
screenshots and their account: "all checks pass".
- **The popup:** "Open dashboard" and "Settings" side by side under
  "Inspect an element". There's no "Manage": Blocked sites shows its count,
  and "Block ww3.mangafreak.me" on a real site.
- **Downloads in the popup,** on `download-page.html`:
  - **off:** "Off. Turn it on to check each finished download's file type.
    Your browser may ask you to allow it.", word for word, with "Turn on
    download checks" beside "Check a file";
  - **on:** "On. No download has been checked since the browser or
    WebSentinel last started, or the checks were turned on.", with "Turn
    off download checks".
- **The reload line on a real site,** ww3.mangafreak.me: "On for
  ww3.mangafreak.me." with "Blocked 3 requests on this page: 1 matching
  EasyList (ads) rule and 2 matching EasyPrivacy (trackers) rules. …" and
  no "Reloading the page…". So the count after the reload, which the build
  couldn't measure, shows.
- **The count against the badge,** from the maintainer's screenshots of
  that site:
  - **the first:** the toolbar badge read 5 and the popup 3;
  - **a later one,** from a popup opened afresh: both read 6 ("2 matching
    EasyList (ads) rules and 4 matching EasyPrivacy (trackers) rules").

  Phase 12 found why they can differ (`docs/phases.md`, the Guardian). The
  popup counts once, when it asks, and the badge goes up with each request
  blocked after that, which pages like this go on sending after they load.
  After a switch, the popup now counts as soon as the reload has finished,
  the earliest it can, so a lower count than the badge is to be expected.
  That fits; it wasn't measured on this site.

F40 is resolved.

**2026-12-12, after the merge: the release page's step 13.**
- **What was wrong:** `tests/fixtures/release-page.html` still said to open
  settings "from the popup's Blocked sites line". §3.1 had removed that
  line's "Manage".
- **The fix:** it now says to press "Settings" in the popup.
- **The test:** `tests/release-fixture.test.js` checks the step against
  the popup's button.

---

## Sources

Read 2026-12-09.

- Chrome for Developers, "chrome.tabs"
  (developer.chrome.com/docs/extensions/reference/api/tabs, last updated
  2026-11-09).
- Decision 0005 §2's build note of 2026-10-17 (the reload); decision 0012
  §4 and §5 (the settings page, the popup's table); decision 0050 §2.2 (no
  prompt after a turn-off).
- Chromium, `extensions/browser/permissions/active_tab_permission_granter.cc`,
  main branch, from the chromium/chromium mirror on GitHub (`activeTab`
  across a same-origin reload).
- **Measured:** throwaway headed Brave 1.98.62 runs: the popup closing 315
  ms after its request; the check with the maintainer (§2.1); and the build's
  measurements (Build notes).
