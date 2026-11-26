# WebSentinel — Forms That Open a Page With Access Back (F30)

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go with 3a-A
and 3b-A"): a finding of its own, "Form lets the new tab redirect this
page", and the same frame check for links.

**What's open.** Flag F30 in `docs/integration-review.md`, recorded with
decision 0028: a form can open the page it sends to in a new tab or a named
window, and that page can then change what the person's tab shows, as a
link's can. "Link lets the new tab redirect this page" reads links only.
The form scanner records a form's `target`, but not its `rel`, the page's
`<base target>`, or a button's `formtarget`, and no fixture had a form
aimed at another site's window. The flag asked for a Brave measurement
first.

**Why it needs a decision:** it adds what the form scanner records and a
finding for forms, and the forms fixture gains states.

---

## 1. What the standard says

The HTML Standard (WHATWG, read 2026-11-26 for decision 0028) defines "get
an element's noopener" and "get an element's target" for "an a, area, or
form element". For a form submission, the submitter's `formtarget`, if it
has one, is the target given to "get an element's target" with the form.
So a form's rules are a link's: `_blank` in any case keeps no access back
unless `rel` has `opener`; any other name keeps it unless `rel` has
`noopener` or `noreferrer`; the page's `<base target>` counts when neither
the form nor the button names one.

## 2. What Brave does

Measured 2026-11-26, headless Brave 1.98.62 (Chromium 156), a throwaway
profile. The page was on `localhost:19311`, each form sent to
`127.0.0.1:19311` (another origin), and the page it opened reported whether
it had an opener:

| The form | Where it went | Access back (`window.opener`) |
| --- | --- | --- |
| `target="_blank"` | a new tab | no |
| `_blank` with `rel="opener"`, and `_BLANK` with it | a new tab | **yes** |
| `target="pay-window"`, by GET or by POST | a new tab named `pay-window` | **yes** |
| `pay-window` with `rel="noopener"` or `rel="noreferrer"` | a new tab | no |
| no target, a button with `formtarget="pay-window"` | a new tab named `pay-window` | **yes** |
| `rel="opener"` under `<base target="_blank">` | a new tab | **yes** |
| `target="pay-frame"`, with `<iframe name="pay-frame">` on the page | inside that frame; no new tab | no |

The form's `rel` was read back as `relList`, so Brave supports `rel` on
forms. **Not measured:** a headed window, a name already taken by another
tab, Chrome.

## 3. The change, and the maintainer's choices

- **The form scanner records, for each form:**
  - `rel`, its `rel` attribute as lowercase tokens, as links have;
  - `effectiveTarget`, as decision 0028 records for links: the form's own
    `target`, else the first `<base target>`, else null;
  - for each submit button with a `formtarget`, a submission of its own in
    `submitters`, with its effective target and its destination (its
    `formaction` if it has one);
  - for each of those targets, whether it names a frame on this page
    (`<iframe name>` or `<frame name>`), since a submission aimed there
    opens no window (§2).
- **A form rule** reports each submission to another origin over http(s),
  the same test as the link rule (origins, not the host-name test of
  `detection/host-relations.js` that the other form rules use), whose
  target, by the link
  rule's own logic, opens a page with access back, and doesn't name a frame
  on the page. It's Low, as for links. The logic is shared with the link
  rule, so the two can't disagree.
- **Wording** (decision 0008), one reason per submission:
  - "The form sends what's typed into it to partner.example in a new tab
    and lets that site change what this tab shows. Browsers block this by
    default; this page turned it back on (rel="opener").";
  - "The form sends what's typed into it to partner.example in a window
    named "pay-window", and that site can change what this tab shows.
    Browsers block this by default only for target="_blank", and this form
    has no rel="noopener".";
  - from a button: "One of the form's buttons sends it to …", the rest the
    same.
- **3a, the finding's name:**
  - **A (recommended): a finding of its own,** "Form lets the new tab
    redirect this page", with the link finding's explanation ("A new tab
    with this access can quietly replace this page with another one while
    you're looking at the new tab."). The link finding's label and every
    fixture that names it stay as they are;
  - **B: one finding for both,** relabelled to cover forms, such as "Lets
    a new tab redirect this page". It changes a label the popup, the
    reports and several fixtures and tests use.
- **3b, the same frame check for links:**
  - **A (recommended): yes.** A link whose target names a frame on this
    page loads there, with no window and no access back, and decision
    0028's rule would say "a window named …" for it (its §8 lists this as
    not covered). The link scanner records the same fact and the link rule
    skips it;
  - **B: forms only,** leaving decision 0028 §8's item open.

## 4. What changes for the person

- A form that opens another site in a new tab with `rel="opener"`, or in a
  named window without `rel="noopener"`, gives a Low finding (its own kind,
  with 3a A, so it adds 10 to the score on a page without one).
- A form or (with 3b A) a link aimed at a frame on the same page gives
  none.
- A form that only uses `target="_blank"` gives none, as browsers keep the
  opened page from reaching back.

## 5. Hard boundaries

1. **Secrets:** nothing a field holds is read; the new facts are
   attributes of the form and its buttons, and frame names.
2. **Local-first:** nothing is sent.
3. **Permissions:** none.
4. **Claims:** each reason says what the form does and what the browser's
   default doesn't cover, not that the form is a trick. Sign-in and
   payment hand-offs use this on purpose, which is why it stays Low.

## 6. Testing

- **Node:** the scanner's new fields, with a `<base target>`, a
  `formtarget`, a frame name and clobbering controls named `rel` or
  `target`; the rule over every row of §2; the shared logic giving the link
  rule's answers unchanged. Predictions hashed first, a control on `main`'s
  files, and mutation checks.
- **The forms fixture** (decision 0018's step 4) gains added states, each
  sending to `127.0.0.1:8001` unless it says otherwise: `_blank`; `_blank`
  with `rel="opener"`; a named window; a named window with `rel="noopener"`;
  a button's `formtarget`; a target naming a frame on the page; and a named
  window to this same site. Each lists the browser facts the page checks
  (the form's `target` and `relList`, the button's `formTarget`), its
  prediction, and a landing line for its press with Inspect Mode off.
- **Brave:** Scan Page on each state, the full report, Inspect Mode on a
  button, and a press on each with Inspect Mode off, reading whether the
  opened page has an opener.

## 7. Not in it

- A target naming a tab another page already opened: the submission goes
  there, which a scan can't know.
- `window.open()` from a form's own script.
- Chrome.

## Build notes, 2026-11-26

- **The change, as §3 with 3a A and 3b A:**
  - `scanner/link-scanner.js`: `effectiveTargetFrom()`, `pageFrameNames()`
    and `namesFrame()`, shared with the form scanner; links record
    `targetsFrame`;
  - `scanner/form-scanner.js`: each form records `rel` and
    `submissionTargets`, the form's own submission and each submit control
    setting `formaction`, `formmethod` or `formtarget`, each with its
    action, method, destination, effective target and `targetsFrame`. It's
    kept apart from `submitters`, so the two other form rules see exactly
    what they saw. Attributes are read through `Element.prototype`. §3's
    form-level `effectiveTarget` is the first entry of `submissionTargets`;
  - `detection/new-tab-opener-rule.js` exports `openerAccessKind()`, and
    skips a link aimed at a frame;
  - `detection/form-new-tab-opener-rule.js` (new), in `FORM_RULES`;
  - `popup/presentation.js`: the label and its explanation.
- **Tests set up first,** run already and recorded: the scanner's key list
  for a form, and the report test that counts finding types (now 12).
- **Fixtures, by this decision:** the forms fixture gains group `d`, states
  d1 to d7, sending to `links-landing.html` (whose line reports an opener),
  with facts for the form's `target` and `relList` and the button's
  `formTarget`, and two new kinds of press: a new tab, and a load inside
  the state's frame (d6). The fake page answers the frame-name query, and
  parsed fixture controls and iframes gained `getAttribute`.
- **Predictions,** hashed with nine test, fixture and helper files (SHA-256
  of the predictions beginning `84a69509`, 2026-11-26 12:23:07 UTC):
  - **with the change:** all pass on the first run, but 1770 tests where
    I predicted 1756: `forms-page.test.js` also checks, for each aim, where
    a press lands, two more per state, which I hadn't counted;
  - **positive control:** on `main`'s files 20 failed, against about 21
    predicted. The test listing the flagged states passed on `main`: it
    reads the fixture's own predictions, not a scan;
  - **mutation checks,** each on a scratch copy: 6 of 6 caught. M2, M3 and
    M6 failed exactly the predicted tests. M1 and M4 each failed one fewer,
    the same flagged-states test. M5 (the form's target read through its
    property) failed 2 as predicted, but "a form's rel and where its own
    submission opens" rather than the clobbering test: the prototype's
    property getter also reads past a control named `target`. The
    predictions file shows its arithmetic being worked out, and its
    mutation list numbers two mutants M3.
- **Not verified:** the Brave check, a headed window, Chrome.

## Brave check, 2026-11-27

The maintainer, Brave, WebSentinel reloaded, the forms fixture's d1 to d7
(screenshots of each popup, three full reports, each landing line and the
Inspect panel on every state):

| State | Popup | Landing line after a press, Inspect Mode off |
| --- | --- | --- |
| d1 | 0/100, no findings | a new tab on `127.0.0.1:8001`, `"opener":false`, `"windowName":""` |
| d2 | "Form lets the new tab redirect this page", Low, 1 part, 10/100; the report gives the new-tab reason | `"opener":true`, `"windowName":""` |
| d3 | the finding, Low, 10/100; the report names the window "pay-window" | `"opener":true`, `"windowName":"pay-window"` |
| d4 | 0/100, no findings | `"opener":false`, `"windowName":""` |
| d5 | the finding, Low, 10/100; "One of the form's buttons sends it to 127.0.0.1 in a window named "pay-window" …" | `"opener":true`, `"windowName":"pay-window"` |
| d6 | 0/100, no findings | no new tab: the frame on the page showed `"opener":false`, `"windowName":"pay-frame"` |
| d7 | 0/100, no findings | a new tab on `localhost:8000`, `"opener":true`, `"referrer":"same-origin"`, `"windowName":"pay-window"` |

- **Inspect Mode on each state's button:** the side panel showed the
  finding with its reason on d2, d3 and d5, and none on d1, d4, d6 and
  d7; the destination "A different site" (d7: "This same site"), "This is
  where the button sends its form.", and the landing address.
- **The page's status lines,** in a second set of screenshots, were all
  "as predicted" on d1 to d7: the page's host, each press point, each
  form's action, `target` and `rel` (`relList`), each control's type,
  owner and listing, and d5's button `formTarget` ("pay-window"). Each
  state's prediction text matched its landing line.
- d5's report counted 65 parts of the page where d2's and d3's counted 64:
  d5's page adds one status line, for the button's formTarget.

All as predicted. F30 is resolved.
