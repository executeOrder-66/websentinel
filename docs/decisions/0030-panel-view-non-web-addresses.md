# WebSentinel — The Panel's View of a Non-Web Address (F31)

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go ahead with
decision 0030").

**What was found.** While preparing release 1.0.2's leak test over the
panel's views (decision 0029 §3 A), reading decision 0026's
`inspect/panel-link.js` showed that the view sent to the side panel copies
a destination's `pathname` for every scheme. For a `javascript:` link the
observation's `pathname` is the script itself (`storedPath()` in
`scanner/url-utils.js` keeps it, up to its limit, for the "Unusual link
address" rule). Confirmed by a run of the real content scripts in the test
sandbox: inspecting `javascript:void('MARKERSCRIPT')` sent the panel
`"pathname":"void('MARKERSCRIPT')"`. The panel never draws it: for an
address that isn't http(s) it shows only the scheme (Lesson 10.9.2 §5,
"The Destination Section, and Rendering Safely Around a Known Gap").
That's flag F31 in `docs/integration-review.md`.

**What it isn't.** No hard boundary is crossed: the code goes from
WebSentinel's content script to its own side panel page, over a port, and
isn't stored, shown or sent anywhere. The worker already receives it, as
the rule's input. But decision 0026 §3 says the view holds what the panel
draws, and this doesn't. A `mailto:` link's address would ride along the
same way.

**Why it needs a decision:** it changes an extension file, and the
maintainer's rule gives a fault its own flag, decision and branch.

---

## 1. The change

In `inspect/panel-link.js`'s `destinationOf()`, the view's address keeps
its host, port, path and flags only when the destination is http(s)
(`destination.isHttp`), which is when the panel draws them. Otherwise it
holds the scheme alone (`{ protocol }`), which is all the panel draws.
Nothing the panel shows changes.

## 2. Hard boundaries

1. **Secrets:** less page text leaves the content script.
2. **Local-first:** unchanged.
3. **Permissions:** none.
4. **Claims:** no wording changes.

## 3. Testing

- **Node:** inspecting a `javascript:` link and a `mailto:` link sends a
  view whose address is the scheme alone, and the panel still shows
  "Not an ordinary web address" and the scheme. An http(s) link keeps its
  host and path. Predictions hashed first, with a control on `main`'s
  files and a mutation that copies the path again.
- **Release 1.0.2's leak test** (decision 0029 §3 A) then covers it with
  the release fixture's markers.
- **Brave:** nothing the panel shows changes. Release 1.0.2's Brave pass
  (decision 0029 §4 A) inspects the fixture's "Script link" in step 7,
  which shows the same panel as before.

## 4. Order

Built and merged before release 1.0.2, which then includes it. Decision
0029's list of changes gains this one.

## Build notes, 2026-11-26

- **The change, as §1:** `inspect/panel-link.js`'s `destinationOf()` keeps
  an address's host, port, path and flags only when the destination is
  http(s), and otherwise sends `{ protocol }` alone.
- **Predictions,** hashed with the test file (SHA-256 of the predictions
  beginning `fba9b01f`, 2026-11-26 08:41:36 UTC):
  - **with the change:** 1700 of 1700 pass on the first run, as predicted
    (1 new test: a `javascript:`, a `mailto:` and an `ftp:` link each send
    their scheme alone and keep showing "Not an ordinary web address", and
    an https link keeps its host and path);
  - **positive control:** on `main`'s files exactly the new test failed;
  - **mutation checks:** 2 of 2 caught by it (the path copied for every
    scheme again; the full address kept whenever it has a host, which the
    `ftp:` case catches).
- **Not verified:** Brave. Nothing the panel shows changes; release
  1.0.2's Brave pass inspects the release fixture's "Script link" (step 7).
