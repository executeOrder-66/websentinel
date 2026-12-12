# The Chrome pass (decision 0046)

A checklist for one pass of WebSentinel in Google Chrome, by hand, as each
phase was checked in Brave. It follows the check pages' own steps and
gives Chrome's names where they say Brave's. No check page is changed.

**What it establishes:** WebSentinel, installed unpacked, works in Chrome
158 on macOS as it does in Brave, once. Not other Chrome versions or
systems, and not the Web Store (decision 0046 §3 A).

**Before you start**
- The fixture server: `node tests/serve.js` from the repository's root, as
  for the Brave checks.
- Note Chrome's version (chrome://settings/help) and send it with the
  screenshots.
- Where a page says "Turn Brave Shields off", skip it: Chrome has no
  Shields.
- Send a screenshot wherever a step says **(screenshot)**, and say plainly
  anything that differs from what the step expects.

**Marked (by hand only):** what my scripted run in Chrome couldn't check.
The rest it checked, and your pass confirms it in Chrome's own windows.

## 1. Set up

1. **A new Chrome profile:** the profile button at the right of Chrome's
   toolbar, then add a profile, without signing in. Every step below
   happens in its window.
2. **Load WebSentinel:** chrome://extensions, turn on Developer mode, Load
   unpacked, and pick the repository's `extension` folder, the one Brave
   loads. The card reads WebSentinel 1.0.5, with no Errors button. Open
   Details **(screenshot)**, to record how Chrome words the permissions.
   Pin WebSentinel to the toolbar from the puzzle-piece menu. **(by hand
   only)**

   Chrome, like Brave, writes its own copy of the blocking lists' index
   into `extension/_metadata/`, which Git ignores. Each browser rewrote it
   on loading, and blocking worked in each afterwards (measured with a
   scratch copy, Brave then Chrome then Brave again).

## 2. The release page

`http://localhost:8000/release-page.html`. Its 14 steps as written, but:
- **step 1:** done in §1;
- **step 2:** done in §1;
- **step 5:** a new tab is chrome://newtab;
- **step 4:** open the popup from WebSentinel's toolbar button. Its
  "Ad and tracker blocking" section should give a count, or "No requests
  on this page matched the filter lists.", and not "WebSentinel couldn't
  count what was blocked on this page." My scripted run got the last,
  because a popup opened by a script doesn't get the toolbar click's
  access to the tab. **(by hand only)**
- **step 12, the nine reports:** **(by hand only)**
- **step 14:** done in §9, at the end.

## 3. Blocking and hiding

`http://localhost:8000/blocking-page.html`, as written.
- The popup's count: "Blocked 2 requests on this page: 1 matching EasyList
  (ads) rule and 1 matching EasyPrivacy (trackers) rule." **(by hand
  only)**
- The toolbar badge: 2 **(screenshot; by hand only)**.
- **After a restart of Chrome** (any of the restarts below): reload this
  page. Boxes 1 and 2 are "Hidden" **(by hand only)**. In my scripted
  run, which loads the extension again after a restart, a page loaded 3
  seconds in showed them, and one loaded 6 seconds in hid them.

## 4. Pop-ups

`http://localhost:8000/popup-page.html`, as written.
- The badge: up by one for each closed tab, 6 **(by hand only)**.
- "Restarting the browser": Chrome's setting is Settings, On start-up,
  Continue where you left off. **(by hand only)**

## 5. New tabs

`http://localhost:8000/new-tab-page.html?case=modified`: open the link from
its right-click menu, Open link in new tab, then scan: no new-tab finding.
**(by hand only)** The other cases are optional: my run did each.

## 6. Notifications

`http://localhost:8000/notification-page.html`, as written.
- "Reload WebSentinel in brave://extensions": in chrome://extensions.
- "The real prompt", all of it: Chrome's prompt, and whether the push
  subscription case brings up the same one **(screenshots; by hand
  only)**.

## 7. Downloads

`http://localhost:8000/download-page.html`, all of it, as written **(by hand
only)**:
- "Reload WebSentinel in brave://extensions": in chrome://extensions. Note
  whether Chrome asks for anything.
- Turning on download checks: Chrome's prompt **(screenshot)**.
- If Chrome holds a download and asks whether to keep it, press Keep, and
  say which file it held.
- "A restart": quit and reopen Chrome.
- Delete the downloaded files afterwards.

## 8. Two real sites

bbc.com and theguardian.com: Scan Page, then "Inspect an element" on a
link or two **(screenshots)**.

## 9. The extensions page, last

Back in chrome://extensions: WebSentinel's card has no Errors button. If it
has one, press Errors and send a screenshot. **(by hand only)**

Added after the pass of 2026-12-07, which looked only in §1. An Errors
button was found afterwards: an error the side panel left unread when a tab
left a page while Inspect Mode was on (flag F41, decision 0052).

## What to send

The screenshots, Chrome's version, and each step that differed. A fault
in an extension file gets its own flag, decision and branch, as in Brave.
