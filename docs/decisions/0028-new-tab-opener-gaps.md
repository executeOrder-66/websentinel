# WebSentinel — The New-Tab Opener Rule's Three Gaps (n13, n14, m3)

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go with A and
record F30 for forms"): §3 A, named windows reported; forms recorded as
flag F30 (§8).

**What was found.** The links fixture (decision 0018's step 1, Lesson
11.2.1) has three added links that Brave opened with access back to the
page (2026-11-14), which the `new-tab-opener-access` rule ("Link lets the
new tab redirect this page") doesn't report. They're recorded as gaps in
`docs/test-cases.md`:
- **n13:** another site, `target="_BLANK"`, `rel="opener"`;
- **n14:** another site, a named target (`target="other-window"`), no
  `rel`;
- **m3:** another site, no `target`, `rel="opener"`, on a page whose
  `<base target="_blank">` makes every link open a new tab.

**Why it needs a decision:** it changes a detection rule and what the link
scanner records. Decision 0018 §8 sent gaps found in testing to Part 12;
fixing these three now comes before it (§6).

---

## 1. What happens now

The rule (`detection/new-tab-opener-rule.js`) reports a link to another
site whose `target` attribute is exactly `"_blank"` and whose `rel` has
`opener`, without `noopener` or `noreferrer`. Its own comment lists what it
leaves out: "Named targets (target="checkout") and non-lowercase "_blank".
Whether the implicit-noopener default applies to those was not verified,
so only the exact "_blank" keyword MDN documents is matched." It reads only
the link's own `target`, not a `<base>` element's.

The link scanner records `target` as the raw attribute (`null` if absent)
and `rel` as lowercase tokens (`docs/models.md`).

## 2. What the browser does

**The HTML Standard** (WHATWG, read 2026-11-26):
- **"Get an element's noopener"** (§4.6.5, Following hyperlinks): "If
  element's link types include the noopener or noreferrer keyword, then
  return true." Then, if the link types "do not include the opener
  keyword" and "target is an ASCII case-insensitive match for "_blank"",
  return true. Otherwise (a blob address aside), false.
- **"Get an element's target"** (§4.2.3, The base element): the element's
  `target` attribute if it has one; otherwise the `target` of the first
  `<base>` element with one. Then, if the value contains an ASCII tab or
  newline and a "<", it becomes `"_blank"`.
- **"The rules for choosing a navigable"** (§7.3.1.7): `_self`, `_parent`,
  `_top` and `_blank` are matched ASCII case-insensitively. Any other name
  is looked up among existing navigables. If none has it, a new top-level
  one is made, without an opener only when noopener is true.

**So:**
- `_blank` in any case, with `opener`, keeps the opener (n13);
- a named target keeps the opener unless `rel` has `noopener` or
  `noreferrer` (n14);
- a `<base target>` is the link's target when it has none of its own (m3);
- `opener` with `noopener` or `noreferrer` gives no opener, which is the
  rule's present reading.

**Measured in Brave** (2026-11-14, `docs/test-cases.md`): n13, n14 and m3
each opened a new tab that had an opener, from another site. The lesson's
own n05 (a named target to this same site) had one too. n08 (`_BLANK`, no
`rel`) and n09 (`_blank` to another site, no `rel`) had none.

## 3. The change, and the maintainer's choice

- **The scanner records the effective target** (`effectiveTarget`): HTML's
  "get an element's target", as above. The raw `target` stays as it is.
  `null` means no target anywhere, so the link opens in this tab. The
  press observer already works this out for its own rule (decision 0004),
  except the tab-or-newline step, which isn't added there (§7).
- **The rule reads `effectiveTarget`,** compared ASCII case-insensitively:
  - no target, `_self`, `_parent` or `_top`: this tab, no finding;
  - `_blank`: a finding when `rel` has `opener` (n13, m3), as now;
  - any other name, a **named window**: a finding unless `rel` has
    `noopener` or `noreferrer` (n14). This is the maintainer's choice:
    - **A (recommended): report named windows.** Measured, they give the
      opened site access back, and nothing on the page turns it off. Pages
      that use a fixed name such as `target="_new"` will now show a Low
      finding for each link to another site;
    - **B: leave named windows out,** fixing only n13 and m3. Fewer
      findings, but a measured exposure stays unreported.
  - Unchanged: only links to another site, over http(s), are reported, at
    Low. Both `opener` and `noopener` or `noreferrer` stays unreported.
- **Wording** (decision 0008), one reason per link:
  - `_blank` with `opener`: the present sentence, "The link opens
    partner.example in a new tab and lets that site change what this tab
    shows. Browsers block this by default; this page turned it back on
    (rel="opener").";
  - a named window: "The link opens partner.example in a window named
    "other-window", and that site can change what this tab shows. Browsers
    block this by default only for target="_blank" links, and this link
    has no rel="noopener"." The name is the page's own text, quoted like a
    download's file name, and coded and cut like any reason's page text
    where it's shown (decisions 0015 and 0019).
  - The label ("Link lets the new tab redirect this page") and the context
    line stay.

## 4. What changes for the person

- **Pages that opt in to the opener with `_BLANK`, or through `<base>`,**
  now show the same Low finding as `_blank` does.
- **With A,** links to another site that name a window, with no
  `noopener`, show a Low finding. One finding per page, counted by links,
  so the score rises by at most 10 (Low), and only on a page without one
  already.
- Same-site links stay unreported, as Part 12's provisional labels expect
  for the lesson's n01 to n09 and m1 (all "NO").

## 5. Hard boundaries

1. **Secrets:** nothing new is read from what the person types.
2. **Local-first:** nothing is sent.
3. **Permissions:** none.
4. **Claims:** each reason says what the link does and what the browser's
   default doesn't cover. Neither calls the link unsafe, and the finding
   stays Low: there are ordinary uses, such as sign-in hand-offs.

## 6. Lessons and Part 12

- The rule rests on Lesson 10.14.1 §6 ("New Tabs"), which the lesson map
  says it's consistent with. Chapter 10.14 doesn't cover `rel="opener"`
  otherwise. Named targets and `<base target>` are beyond it.
- Lesson 11.2.1 §4 ("New-Tab Links") has the new-tab links; n12 to n14
  and m3 are ours.
- Decision 0018 §8 sends gaps to "the register and Part 12, as the
  lessons have it". The register's three rows are marked fixed by this
  decision, and the fixture's predictions change with it. Part 12's
  provisional labels don't cover the added links.

## 7. Testing

- **Node:**
  - the scanner: `effectiveTarget` from the link's own target, from
    `<base>`, `null` with neither, an empty own target kept as `""`, and the
    tab-or-newline-and-"<" step;
  - the rule: n13's `_BLANK`, m3's `<base>`, n14's named window (or not,
    with B); `_self`, `_parent` and `_top` in any case give none;
    `noopener` or `noreferrer` with a named window gives none; a name that
    only looks like `_blank` with a non-ASCII letter counts as a name;
  - the fixture: the new-tab group's finding count goes from 1 to 3 (n12,
    n13, n14), and the `<base>` group's from 0 to 1 (m3), score 10.
    Written and hashed before the first run.
- **Mutation checks,** hashed first.
- **Brave:** Scan Page on the links fixture's new-tab group and its
  `<base>` group: the finding, with each link's reason.

## 8. Not covered

- A name that matches a frame on the page loads the link in that frame,
  not a new window. The reason would still say "a window named …". Not
  checked. **Covered since decision 0032 §3b:** the link scanner records
  `targetsFrame`, and the rule skips such a link.
- `<form target>`: the form rules don't read a target, and the form
  scanner doesn't record a form's `rel` or a button's `formtarget`. The
  standard covers forms the same way, but nothing here measured them, and
  forms often target a frame on the page. Recorded as flag F30 (decision
  0032), for its own decision with fixture states and a Brave measurement
  first (the
  maintainer, 2026-11-26). The rule's comment, which said no form rules
  existed, now says so.
- The press observer's target (decision 0004) doesn't apply the
  tab-or-newline step. That's a different rule; left as is.

## Build notes, 2026-11-26

- **The change, as §3 A describes:**
  - `scanner/link-scanner.js` records `effectiveTarget` beside `target`:
    the link's own target, even an empty one, else the first `<base>`
    element's, else `null`, with the tab-or-newline-and-"<" step. The base
    is read once per scan;
  - `detection/new-tab-opener-rule.js` reads it, compares keywords ASCII
    case-insensitively (only A to Z folded), and reports a named window
    with its own sentence. Its comment cites the HTML Standard and F30;
  - `docs/models.md` lists the field.
- **Fixtures, by this decision:** the links fixture's new-tab group now
  predicts a count of 3 and its `<base target>` group a count of 1, score
  10, with `effectiveTarget` in m1's and m3's records. On the smoke page
  the named-target link (`target="checkout"`, `rel="opener"`) moves from
  the controls into Group 4: the popup's count for "Link lets the new tab
  redirect this page" is 2, with 2 reasons; the raw total stays 165. The
  test sandbox's fake page answers `base[target]`.
- **Predictions,** hashed with eight test and fixture files (SHA-256 of
  the predictions beginning `feb81e45`, 2026-11-26 08:12:19 UTC):
  - **with the change:** 1699 tests, as predicted. On the first run 2
    failed that I hadn't predicted, both asserting the behaviour this
    decision changes: the links fixture's reasons for the new-tab group
    (now n12's sentence once, since n13's is the same, and n14's), and the
    smoke page's "no control link trips any rule", where the named-target
    link was a control. I hadn't searched for them. The first was updated;
    for the second, the link moved into Group 4 (30 controls). Then 1699 of
    1699 pass;
  - **positive control:** on `main`'s files, the 15 predicted failed, and
    the reasons test I updated after hashing failed too (16);
  - **mutation checks,** each on a scratch copy: 9 of 9 caught. 6 failed
    exactly the predicted tests. M2 (case-sensitive keywords), M4 (named
    windows never reported) and M8 (the reason without the name) each also
    failed the reasons test updated after hashing, and M8 failed the
    look-alike test too, which reads the named-window wording; that one I
    didn't predict.
- **Not verified:** the Brave check (the links fixture's two groups and the
  smoke page); Chrome.

## Brave check, 2026-11-26

The maintainer, Brave, WebSentinel reloaded (screenshots of each popup,
the full reports and the Inspect panel):
- **`links-page.html?group=new-tab`:** "Link lets the new tab redirect this
  page", Low, 3 parts of the page, "Risk score: 10/100." The full report
  ("including 13 links, 1 button, 0 forms and 0 embedded frames") gave two
  reasons: the new-tab sentence for `elsewhere.localhost`, and "The link
  opens elsewhere.localhost in a window named "other-window", …".
- **`links-page.html?group=base-target`:** the same finding, Low, 1 part,
  10/100, with the new-tab sentence (3 links).
- **`smoke-page.html`:** the popup's six findings, with "Link lets the new
  tab redirect this page" at Low, 2 parts, and "Risk score: 100/100." The
  full report gave its two reasons, the second naming the window
  "checkout". It counted 335 parts of the page, from 329: moving the
  named-target link into Group 4's table added a row of cells and code
  elements. 40 links, 7 buttons, 16 forms and 1 embedded frame, as before.
- **Inspect Mode on n14** ("other origin, named target"): the side panel
  showed `<a>`, the finding at Low with the named-window reason, and "A
  different site", `elsewhere.localhost:8001/links-landing.html`.

All as predicted. n13, n14 and m3 are resolved.
