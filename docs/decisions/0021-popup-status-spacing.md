# WebSentinel — Space Above the Popup's Status (F24)

**Date:** 2026-11-17
**Status:** Accepted 2026-11-17 by the maintainer ("approved"), as drafted.

**What was found.** In the Brave check of decision 0018's step 3
(2026-11-16), every screenshot of the popup showed "Status" right under the
"Open dashboard" button, with no space between them. That's flag F24 in
`docs/integration-review.md`.

**Measured, 2026-11-17.** `popup/popup.html` opened from disk in a
throwaway headless Brave 156.1.98.62 (its own profile and port, no
extension; the popup's scripts can't run there, which changes no box), at
400 by 900:

| Between | Gap |
| --- | --- |
| "Current Page" and Scan Page | 16 px |
| Scan Page and "Inspect an element", and that and "Open dashboard" | 6 px |
| "Open dashboard" and "Status" | 0 px |
| The note under "Open dashboard", when shown, and "Status" | 0 px |

**Why it needs a decision:** it changes an extension file, which decision
0018 kept out of its steps (§8), and a fault found in a Brave check gets its
own flag, decision and branch, as F20 (0019) and F21 (0020) did.

---

## 1. Why there is no space

In `popup/popup.css`:

- every `section` has `margin-bottom: 16px`, so "Current Page" has 16 px
  below it;
- the three buttons and their two notes aren't in a section. The buttons
  have `margin-top: 6px` and nothing below them;
- a section's heading has `margin: 0 0 4px`, nothing above it.

So nothing puts space between the last button, or its note, and the Status
section.

## 2. The change

One rule in `popup/popup.css`:

```css
.scan-status {
  margin-top: 16px;
}
```

- **16 px** is the space the popup already puts after a section.
- **On the Status section, not on the button,** so the space is the same
  whether the note under "Open dashboard" shows or not. On the button it
  would sit between the button and its note, and leave the note against
  "Status".
- No markup, script, wording, permission or stored data changes, and the
  page's content security policy is the same.

## 3. Hard boundaries

None is touched: this is a style rule on WebSentinel's own popup. It reads
nothing, stores nothing and sends nothing.

## 4. Testing

- **The measurement again,** after the change: "Open dashboard" to "Status"
  16 px, the note to "Status" 16 px, and the other gaps unchanged (16, 6
  and 6).
- **No new Node test.** Node has no layout, so a test could only read the
  CSS text, and that would restate the rule rather than check the popup.
  The full suite must pass unchanged. The measurement with the rule taken
  out is the "before" table above.
- **Brave:** reload WebSentinel, then open the popup on any page. The space
  between "Open dashboard" and "Status" should match the space between
  "Current Page" and "Scan Page". Then press Scan Page on a fixture page:
  the space stays when the Status section shows a severity badge and a
  score.

## 5. Alternatives

- **B, `margin-bottom` on the dashboard button.** Same space when the note
  is hidden, but with the note shown the space would come before the note,
  and the note would touch "Status".
- **C, wrap the buttons and notes in their own container** with 16 px
  below it. It describes the layout better, but it changes `popup.html`,
  whose text several tests read, for the same result.
- **D, leave it for F17,** the settings page's styling pass, later. You
  asked for this one now.

## 6. Still out of scope

- F17 (the settings page's styling) and F22 (the selection's outline over
  the panel).
- The popup's other gaps, which weren't measured here.

---

## Build notes, 2026-11-17

- **`popup/popup.css`** gains the rule of §2, beside the buttons' own
  spacing, with a comment that names this decision. `.scan-status` is used
  only in `popup/popup.html`, and `popup.css` is loaded only there.
- **Measured again,** the same way as the table above:

  | Between | Before | After |
  | --- | --- | --- |
  | "Current Page" and Scan Page | 16 px | 16 px |
  | Scan Page and "Inspect an element", and that and "Open dashboard" | 6 px | 6 px |
  | "Open dashboard" and "Status" | 0 px | 16 px |
  | The note under "Open dashboard" and "Status" | 0 px | 16 px |

  The "before" column is the rule taken out, so it stands for the mutation
  check a Node test can't make.
- **Tests:** 1170 pass, unchanged; none added (§4).
- **The Brave check, 2026-11-17,** passed (`docs/phases.md`), after
  WebSentinel was reloaded: on a real site (tryhackme.com, no finding) and
  on the controls fixture's p5 (Medium, 25/100), the space between "Open
  dashboard" and "Status" matched the one between the "Current Page" line
  and Scan Page, about 32 screen pixels in each screenshot, 16 px at the
  display's scale of two. With p5's finding, the badge and the score sit
  below "Status" with the same space above it. F24 is resolved.
- **Not verified:** Chrome; the dashboard button's note shown in Brave
  (it appears only when the dashboard can't be opened), which the
  measurement covers.
