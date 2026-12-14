# WebSentinel 1.0.6

**Release date:** 2026-12-14, after the short Brave pass (decision 0054
§4).
The annotated tag `v1.0.6` is on the merge commit that brings this version
to `main`. `v1.0.0` to `v1.0.5` stay where they are (Lesson 10.18.3 §4, "The
Git Tag": a later change gets a new tag, never a moved one).

**What 1.0.6 is:** 1.0.5 (`docs/release-1.0.5.md`) with nine decisions
since. Seven change the extension, each built on its own branch and checked
in Brave. It's checked in Brave, and once in Chrome 158 on macOS (decision
0046), and installed unpacked.

## What changed since 1.0.5

- **Check a file.** A new page, from the popup or the dashboard (Downloads
  → "Check a file"):
  - you choose or drop one file, and it's read on this computer only;
  - it compares how the file starts with its name, and lists an archive's
    files without unpacking them;
  - it notes passwords and Office macros;
  - it shows a SHA-256 fingerprint you can search on VirusTotal yourself.

  Nothing is sent or kept (decision 0047; flag F36). It recognises disk
  images, macOS packages, Java programs, scripts, many archive, audio,
  video and image kinds, and a ZIP hidden after a file's own data
  (decisions 0048 and 0049; flags F37 and F38).
- **The popup:**
  - one Settings button beside "Open dashboard";
  - download checks can be turned on and off in the popup too;
  - after "Turn off for this site" or "Turn on for this site",
    "Reloading the page…" goes once the page has reloaded, and the new count
    shows (decision 0051; flag F40).
- **The settings page names no browser.** "Turning this on asks your
  browser to let WebSentinel "Manage your downloads". Your browser may ask
  you to allow it." (decision 0050; flag F39).
- **No false "Errors"** on the extensions page after leaving a page while
  Inspect Mode was on (decision 0052; flag F41).
- **A blocked address's user name and password are left out.** When a
  blocked site's address had them (`http://name:password@site/`), the
  warning page's own address held them too, and the browser's history kept
  that. Now they're left out:
  - the warning page says "WebSentinel left them out";
  - "Open it once" opens the site without them (decision 0053; flag F35).

  **If you opened such an address with WebSentinel 1.0.5 or earlier,** your
  browser's history may still hold them, in a WebSentinel entry. Search
  your history for `warning.html` and delete the entries you don't want
  kept. Brave's history search finds them by their address. Chrome's
  wasn't checked.

**Documents and checklists only:**
- the Allow rule's reach closed as an accepted limit (decision 0045; flag
  F18);
- the Chrome pass (decision 0046; flag F14);
- the release page now ends by looking for an Errors button.

## Permissions

None added. The manifest is unchanged since 1.0.5 but for its version.
Nothing is sent anywhere, as before.

## The MVP checklist

17 met, 6 met in part, none not met, as at 1.0.5. The file check adds to
line 20 ("Basic suspicious download awareness"), which was already met.

## Tests

2,026 pass (1,889 at 1.0.5). The release page's own counts are now 156
parts of the page (159 with `?veil`), for its closing step. Its scan,
findings and reports don't change.

## Still open

From `docs/integration-review.md`:
- **F34:** there's no incident report (MVP line 22, met in part).

F14 and F18 are closed, and F35 to F41 are resolved, in this release.
