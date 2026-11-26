# WebSentinel — Release 1.0.2

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go with A for
§3 and §4"): the leak test covers the panel's views (§3 A), and the
release fixture's steps run once in Brave before the tag (§4 A). Preparing
§3 found flag F31, fixed first by decision 0030, which 1.0.2 includes.

**What it is.** Version 1.0.1 was tagged on 2026-11-03 (`v1.0.1`,
`docs/release-1.0.1.md`). Since then eleven decisions have changed the
extension, each built on its own branch, checked in Brave and merged. The
manifest still says 1.0.1. A release gives that state a version number, a
record of what changed, and a tag. It follows 1.0.1's path (`docs/phases.md`,
"Release 1.0.1") and Lesson 10.18.3 §4 ("The Git Tag"): a later change
gets a new tag, never a moved one.

**Why it needs a decision:** it changes the manifest's version, and §3
proposes a check the release adds.

---

## 1. What's in 1.0.2

Every change to `extension/` since `v1.0.1`, each with its Brave check:

| Decision | What changes for the person | Brave check |
| --- | --- | --- |
| 0019 (F20) | Invisible characters, and ones that flip the direction of text, show as codes such as `[U+202E]` on the full report page and in the Inspect panel, so a page's file name can't reverse WebSentinel's sentence | 2026-11-05 |
| 0020 (F21) | The invisible-layer check looks past WebSentinel's own panel, which had hidden buttons from it | 2026-11-16 |
| 0021 (F24) | Space above the popup's "Status" | 2026-11-17 |
| 0022 (F25) | The Inspect panel shows the text a page hides apart, under "Hidden on the page:" | 2026-11-19 |
| 0023 (F26) | Esc stops Inspect Mode after a click inside an embedded frame | 2026-11-25 |
| 0024 (F27) | A finished download is placed on the page that started it: the worker waits up to 2 seconds for the tabs' answers, not half a second | 2026-11-25 |
| 0025 (F28) | While inspecting, a click on an advertisement or any frame inspects the frame instead of reaching it | 2026-11-26 |
| 0026 (F29) | Inspect Mode's results show in the browser's side panel, beside the page, which narrows; nothing is covered, and a page's dialog can't grey the panel out (F22, F23) | 2026-11-26 |
| 0027 (F2, F8, F19) | No "content script loaded" line in pages' consoles; a scan of a browser page no longer shows "Errors" on the card; unused code removed | 2026-11-26 |
| 0028 | "Link lets the new tab redirect this page" also catches `_BLANK`, a named window and a page-wide `<base target>` | 2026-11-26 |
| 0030 (F31) | Nothing visible: the summary sent to the side panel carries only the scheme of an address that isn't http(s), so a `javascript:` link's script stays in the page script | with this release (§4) |

**Permissions:** one added, `"sidePanel"` (decision 0026), with its ledger
row. Chrome's permissions list shows no install warning for it (read
2026-11-26). Nothing is sent anywhere, as before.

**Tests:** 1700 pass on `main` (906 at 1.0.1).

## 2. The release steps, as 1.0.1's

- **The version:** the manifest's `version` moves from `1.0.1` to `1.0.2`.
  The release fixture's step 2 ("The card reads WebSentinel 1.0.1") and
  its test follow it.
- **`docs/release-1.0.2.md`:** what changed since 1.0.1 (§1), the new
  permission and what reloading does with it, and what's still open (§5).
  The MVP checklist and the known limitations stay 1.0.0's unless a change
  above moves a line, which the notes would say.
- **The README's version paragraph** and `CLAUDE.md` name 1.0.2.
- **The tag:** after the maintainer approves the merge, an annotated tag
  `v1.0.2` on the merge commit, made locally. `v1.0.0` and `v1.0.1` aren't
  moved. Pushing and publishing stay out (decision 0016 §10).

## 3. A check the release adds, the maintainer's choice

Since 1.0.1, page text has a new path: Inspect Mode sends what the panel
draws to the side panel page over a port (decision 0026). The release
fixture's leak test (decision 0016 §4) plants marker secrets (a link's
credentials, query and fragment, a `javascript:` and a `data:` payload, a
prefilled value, a typed password) and checks that none reaches the stored
scan, the activity record or any report. It doesn't see the panel's
views.
- **A (recommended):** the leak test also inspects the fixture's elements
  that hold markers (the password field with typed text, the link with
  secrets in its address, the `javascript:` and `data:` links, the
  prefilled field), and checks that no marker reaches a view the panel is
  sent. A mutation that lets one through shows the check can fail.
- **B:** the release changes only the version; the panel's path stays
  covered by decision 0026's own test, which checks one link's query and
  credentials.

## 4. A Brave pass on the release fixture, the maintainer's choice

1.0.1 needed no Brave pass of its own, since no code changed after
decision 0017's check. For 1.0.2 each change had its own check, but the
release fixture's end-to-end steps (decision 0016 §4) haven't been run as a
whole since 1.0.0's pass, as far as `docs/phases.md` records: Phase 25
only served the page from the second address. Inspect Mode's step now
uses the side panel.
- **A (recommended):** run the fixture's steps once in Brave before the
  tag, in a new profile as step 1 says. The card reads WebSentinel 1.0.2
  with no Errors button, the scan and the reports are as the steps
  predict, Inspect Mode's step shows its results in the side panel, and the
  page's readout names the classes the page sees.
- **B:** tag on the strength of each decision's own check.

## 5. Still open in 1.0.2

The release notes list them, from `docs/integration-review.md`:
- F3 (no cap on tabs or on a scan record), F4 (a link's embedded user name
  gives no finding), F6 (a page can tell Inspect Mode is on), F7 (two
  failure paths never tried in a browser), F9 (no rule reads the button or
  frame observations), F10 (a long reason cut at 300), F12 (pop-ups closed
  after they open), F13 (same-tab navigations not paired with presses),
  F14 (never tested in Chrome), F17 (the settings page is plain), F18 (the
  Allow rule reads neighbouring text), F30 (forms' targets not checked);
- F11 closed as kept; F2, F8 and F19 to F29 resolved; F31 fixed by
  decision 0030, checked with this release's Brave pass.

## 6. Hard boundaries

1. **Secrets:** no change; §3 A adds a check.
2. **Local-first:** no change.
3. **Permissions:** the release adds none beyond decision 0026's
   `"sidePanel"`, already in the ledger.
4. **Claims:** the release notes say what each change does, checked in
   Brave and never in Chrome, installed unpacked.

## 7. Testing

- The version test: `1.0.2`, in a form Chrome accepts (its existing
  checks).
- With §3 A: the leak test over the panel's views, with a mutation that
  lets a marker through, predictions hashed first.
- The whole suite on the release branch.
- With §4 A: the Brave pass.

## 8. Not in it

Pushing the branch or the tag, publishing, a store listing, and the Chrome
pass (decisions 0002 and 0016 §10).

## Build notes, 2026-11-26

- **Order:** preparing §3 found flag F31, fixed first by decision 0030 and
  merged before this branch began; §1 lists it.
- **The release steps, as §2:**
  - the manifest says `1.0.2`; the release fixture's step 2 and its test
    follow;
  - `docs/release-1.0.2.md`, with line 13 of the MVP checklist resting on
    the side panel and the count unchanged (15, 6, 2);
  - the README's version paragraph and `CLAUDE.md`.
- **§3 A, the leak test over the panel's views:** the release fixture's
  test inspects, with a panel connected, the four links that hold markers
  or another scheme (the one with secrets in its address, the
  `javascript:`, `data:` and `mailto:` links), the two sign-in fields, the
  Sign in button and the textarea. Every field's value reads as the typed
  marker. Each of the eight reaches a result, and no marker appears in
  anything the panel was sent. A second test shows the search finds a
  marker planted in a view.
- **Predictions,** hashed with the test file and the fixture page (SHA-256
  of the predictions beginning `66988d9e`, 2026-11-26 08:51:01 UTC):
  - **with the change:** 1702 tests, as predicted. On the first run the
    new leak test failed, which I hadn't predicted: the textarea's view
    carried `MARKERTEXTAREA`. The test sandbox's fake page gave a
    textarea's own `innerText` as its text. Measured in headless Brave
    1.98.62 (Chromium 156): a textarea's own `innerText` is `""`, untouched
    and after a new value, while its `textContent` is the default text
    (decision 0022 had measured only a box holding one). So in a browser
    the panel gets no text from a textarea. The fake was corrected to that
    measurement, for textareas only. Then 1702 of 1702 pass;
  - **positive control:** on `main`'s files exactly the version test failed
    (`main` says 1.0.1); the leak tests passed there, since decision 0030
    is merged;
  - **mutation checks:** 2 of 2 caught, each failing exactly the predicted
    tests (decision 0030 undone: 2; the whole observation added to the
    view: 3).
- **Not verified yet:** the Brave pass (§4 A); Chrome.

## Brave pass, 2026-11-26 (§4 A)

The maintainer, Brave, a new profile, the release fixture's steps
(screenshots, and the nine saved reports):
- **Step 2:** the card read "WebSentinel 1.0.2", with no Errors button.
  Details listed one permission line, "Block content on any page", and
  site access "On all sites": the side panel permission adds no line.
- **Steps 3 and 4:** 153 parts of the page, 11 links, 4 buttons, 2 forms and
  1 embedded frame; "Highest severity: High", 65/100, "Unusual link
  address" at High on 2 parts and "Password or payment form sends to
  another site" at Medium on 1, in the popup and the full report.
- **Step 5:** on `brave://newtab`, the popup's "Couldn't reach this page…"
  sentence.
- **Step 7,** in the side panel beside the page:
  - the Password field: `<input> type="password"`, no finding, no
    destination, and no `MARKERTYPED`;
  - Sign in: the form finding at Medium, "A different site", "This is where
    the button sends its form.", `127.0.0.1:8000/collect`, and nothing
    about sending unencrypted;
  - the Allow after "Click Allow to continue": the Allow finding at Low,
    with its four reasons; the Allow after "Weather today": no finding;
  - "Script link": "Unusual link address" at High, and the destination
    "Not an ordinary web address", `javascript:` only (decision 0030);
  - "Address with secrets": no finding, `other.example/p`, and the notes
    about the left-out query and the user name or password; no word
    starting `MARKER`;
  - the page's table: 9 elements added, classes `websentinel-frame-shield`
    and `websentinel-inspect-highlight`, 0 readable, "no".
- **Step 8:** each of the three links opened the panel for that link
  ("This same site", `localhost:8000/release-page.html`).
- **Step 9:** after Esc, a click on "Stops the click" took the page to
  `#stopped`, and the table read 1 navigation. Since each of the three
  links goes to a fragment of its own and the count was 1 after the
  control, none of the presses in step 8 navigated; the maintainer didn't
  report a count of their own.
- **Step 10:** `?veil` showed 156 parts and 12 links; the scan added
  "Invisible layer may catch your clicks" at High ("Clicking the middle of
  1 link on this page would hit this layer instead."), 100/100.
- **Step 11, not as the step's numbers:** the Overview read 2 tabs, 4
  scans, 22 elements inspected and 12 finding events (high 6, medium 5,
  low 1), where the step says 2, 2, 15 and 8 (4, 3, 1). The reports'
  breakdowns account for each difference: the first tab had 3 scans, not
  1 ("In this tab you ran 3 scans"), and 22 inspections, of which 16 went
  to links on this same site, where the steps make 9 (the three links,
  three times each). With those, the finding events add up exactly: 6
  from the first tab's scans and 3 from the veil's (9 "by scans"), 3 from
  inspections (Sign in, the first Allow and the script link), so high
  3 + 2 + 1, medium 3 + 1 + 1, low 1. The events add up too: 34 in the
  first tab and 4 in the other, 38. So more scans and presses were made
  than the steps ask for; nothing was counted wrongly. This is read from
  the reports, not from a count the maintainer gave.
- **Step 12:** the nine reports (Session Activity, and Tab Activity and
  Page Scan for the first tab, each as plain text, Markdown and PDF) hold
  no word starting `MARKER`. The Page Scan Report gives 153 parts, 65/100
  and the two findings with their reasons, addresses defanged.
- **Step 13:** a click on "Blocked site" opened WebSentinel's warning page
  ("This site is on your blocked list", `blocked-release.localhost`,
  `http:`, port 8000).

All as predicted, apart from step 11's numbers, explained above. Release
1.0.2 is ready to tag.
