# WebSentinel — Three Open Flags Closed as Accepted Limits (F6, F12, F13)

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("approved, commit and go
with F7"), as the first step of the order agreed that day ("go with step 1,
draft the decision, and I want both missing MVP lines closed").

**What it is.** Three of the integration review's open flags
(`docs/integration-review.md`) describe limits that come with how
WebSentinel works, or that an earlier decision put out of scope on
purpose. Left open, they read as work waiting to be done. This decision
closes each as an accepted limit: it stays listed for the person in the
README's "Known limitations", says why it's accepted, and says what would
reopen it.

**Why it needs a decision:** accepting a limit is the maintainer's call.
Nothing in `extension/` or `tests/` changes, so there's nothing to check
in Brave.

---

## 1. F6: a page can tell Inspect Mode is on

- **What happens:** while Inspect Mode is on, the page can see
  WebSentinel's outlines (`websentinel-inspect-highlight`), its clear
  layers over frames (`websentinel-frame-shield`, decision 0025) and a
  narrower window (decision 0026). The release fixture's readout measured
  it in Brave on 2026-11-26 and 2026-11-27. Since decision 0026 the panel
  is beside the page, so the page can't read what WebSentinel found.
- **Why it's accepted:** each of the three is part of how Inspect Mode
  works. An outline the person can see has to be drawn in the page; the
  layers over frames are what stop a press reaching an advertisement
  (F28); the side panel narrows the window by design. Hiding them from
  the page isn't possible from an extension's content script, which shares
  the page's document. What a page learns is that someone is inspecting it,
  not what WebSentinel concluded.
- **The cost, stated:** a page could change what it does while it's being
  inspected. A page scan, which adds nothing to the page, isn't affected.
- **For the person:** the README already says "A page can tell you're
  inspecting it: WebSentinel's outlines and its layers over frames are on
  the page, and the page gets narrower."
- **Reopen if:** the browser offers a way to draw over a page from outside
  its document.

## 2. F12: pop-ups are closed after they open

- **What happens:** pop-up blocking (decision 0009) closes a tab a page
  opens when its address is on EasyList's `$popup` rules. By then the tab
  has opened and its first request has gone out.
- **Why it's accepted** (decision 0009 §2 and §10):
  - `declarativeNetRequest` has no resource type for "opened as a pop-up",
    and blocking its `main_frame` would also stop a person going to the
    address on purpose and leave the tab open on a blocked page;
  - blocking `webRequest` isn't available to this extension (Lesson
    10.15.2 §3, "What Cannot Be Intercepted Perfectly", measured it
    dropped silently for an unpacked extension);
  - stopping `window.open` first needs a wrapper in the page's own world,
    a scriptlet, which decision 0005 §6 leaves out, and which the page
    could read and get around.
- **For the person:** the README already says "A pop-up is closed after it
  opens."
- **Reopen if:** Chrome gives `declarativeNetRequest` a way to match a
  pop-up, or scriptlets come into scope.

## 3. F13: same-tab navigations aren't paired with presses, and presses inside frames aren't seen

- **What happens:** "New tab opened right after a click" (decision 0004)
  ties a press to a tab the page opens. It doesn't pair a press with the
  same tab going to another page, and its press observer runs in the top
  frame only, so a press inside an embedded frame isn't seen by a page
  scan.
- **Why it's accepted,** as a scope choice rather than a limit of the
  browser:
  - same-tab pairing is Lesson 10.14.2's departure and arrival design,
    where most of the lesson's measured failures are: departures lost while
    the page parses or the worker is stopped, and false pairs after a 204
    answer or a download (decision 0004 §1; Lesson 10.14.2 §7, "Avoiding
    False Causation Claims"). Getting it right would likely need
    `webNavigation`, whose install warning is "Read your browsing history."
    (decision 0004 §6);
  - presses inside frames need observers in every frame and a way for the
    top frame's scan to learn of them (decision 0004 §6). Inspect Mode
    already keeps a press from reaching a frame (decision 0025).
  - `CLAUDE.md` lists both as out of scope for this build pass.
- **For the person:** the README already lists "same-tab navigations" and
  "what happens inside embedded frames" under "Not checked".
- **Reopen if:** either is brought into scope by its own decision.

## 4. What changes

- `docs/integration-review.md`: F6, F12 and F13 each marked "Closed,
  accepted limit (decision 0034)", with the reason and the reopen
  condition.
- `docs/phases.md` and `CLAUDE.md`: a short entry each.
- No change to the README, whose "Known limitations" already lists all
  three, to the release notes, which describe their releases as they were,
  or to any extension file or test.

## 5. What comes next, as agreed

The maintainer's order for the flags still open, from 2026-11-27:
1. this decision;
2. F7, the two failure paths tried in Brave on a broken scratch copy;
3. F3, the storage worst case measured, with a cap only if needed;
4. F9's first half: a check for embedded frames, closing MVP line 10
   ("Basic suspicious iframe analysis", not met);
5. shortened-link detection, closing MVP line 6 ("Shortened URL detection",
   not met), from the link fixture's s1 to s4. **The maintainer wants both
   missing MVP lines closed;**
6. release 1.0.4;
7. F9's second half (buttons), F10, then F17, and F33 with them (added
   2026-11-27 by the maintainer: F33 was found after this order was
   agreed);
8. F18 after Part 12's evaluation; F14, the Chrome pass, last, after a scope
   decision.

## 6. Hard boundaries

No change to any of the four: nothing is read, sent, permitted or claimed
differently.
