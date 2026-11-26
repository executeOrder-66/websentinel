# WebSentinel 1.0.2

**Release date:** pending the Brave pass and the maintainer's approval
(decision 0029). The annotated tag `v1.0.2` goes on the merge commit that
brings this version to `main`. `v1.0.0` and `v1.0.1` stay where they are
(Lesson 10.18.3 §4, "The Git Tag": a later change gets a new tag, never a
moved one).

**What 1.0.2 is:** 1.0.1 (`docs/release-1.0.1.md`) with eleven decisions
since, each built on its own branch and checked in Brave. It's checked in
Brave, never in Chrome, and installed unpacked.

## What changed since 1.0.1

**Inspect Mode**
- **Its results show in the browser's side panel,** beside the page, which
  narrows while the panel is open. Nothing on the page is covered, a
  page's own dialog can't grey the panel out, and the page can't cover,
  remove or read it (decision 0026; flags F29, F22, F23).
- **A click on an advertisement or any embedded frame inspects the frame**
  instead of reaching it (decision 0025; F28).
- **Esc stops Inspect Mode** after a click inside a frame (decision 0023;
  F26).
- **Text a page hides is shown apart,** under "Hidden on the page:"
  (decision 0022; F25).
- **Invisible characters, and ones that flip the direction of text, show
  as codes** such as `[U+202E]`, there and on the full report page, so a
  page's own text can't reverse WebSentinel's sentence (decision 0019;
  F20).
- **The invisible-layer check looks past WebSentinel's own elements,**
  which had hidden buttons from it (decision 0020; F21).
- **What the side panel is sent** holds only what it draws: an address
  that isn't http(s) is sent as its scheme alone, so a `javascript:` link's
  script stays in the page script (decision 0030; F31).

**Checks**
- **"Link lets the new tab redirect this page"** also catches `_blank`
  written in capitals with `rel="opener"`, a link that names a window
  without `rel="noopener"`, and a page-wide `<base target>` (decision 0028).
- **A finished download is placed on the page that started it:** the
  worker waits up to 2 seconds for the tabs' answers, not half a second
  (decision 0024; F27).

**Small fixes**
- Space above the popup's "Status" (decision 0021; F24).
- No "WebSentinel content script loaded." line in pages' consoles; a scan
  of one of the browser's own pages no longer shows "Errors" on the
  extension's card; unused code removed (decision 0027; F8, F19, F2).

## Permissions

One added: `"sidePanel"`, for Inspect Mode's panel (decision 0026), traced
in `docs/architecture.md`'s permission ledger. Chrome's permissions list
shows no install warning for it (read 2026-11-26). For an unpacked install,
reloading the extension picks it up. Nothing is sent anywhere, as before.

## The MVP checklist

1.0.0's checklist (`docs/release-1.0.0.md` §3) keeps its count: 15 met, 6
met in part, 2 not met. One line's evidence changed: line 13 ("Right-side
element inspection panel") rested on a closed-shadow panel fixed to the
page's right edge, and now rests on the browser's side panel (decision
0026), which Brave put on the right. Line 5 ("New-tab indicators") stays
met in part: decision 0028 catches more opener cases, and a plain new-tab
link still isn't flagged, by design.

## Tests

1702 pass (906 at 1.0.1). The release fixture's leak test, which plants
marker secrets and checks every store and report, now also inspects the
fixture's marker-holding elements and checks the views sent to the side
panel (decision 0029 §3).

## Still open

From `docs/integration-review.md`:
- **F3:** no cap on tabs or on a scan record;
- **F4:** a link's embedded user name gives no finding;
- **F6:** a page can tell Inspect Mode is on (outlines, layers over
  frames, a narrower window);
- **F7:** two failure paths never tried in a browser;
- **F9:** no rule reads the button or frame observations;
- **F10:** a long reason cut at 300 characters can lose its own words;
- **F12:** pop-ups are closed after they open;
- **F13:** same-tab navigations aren't paired with presses;
- **F14:** never tested in Chrome;
- **F17:** the settings page is plain;
- **F18:** the Allow rule reads neighbouring text;
- **F30:** a form's target isn't checked for opener access.

F11 was closed as kept (decision 0027).
