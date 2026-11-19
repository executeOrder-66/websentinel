# WebSentinel — Hidden Text in the Inspect Panel (F25)

**Date:** 2026-11-19
**Status:** Accepted 2026-11-19 by the maintainer ("approved"), as drafted:
CSS-drawn text stays out (§6 F).

**What was found.** In the Brave check of decision 0018's step 4
(2026-11-19), Inspect Mode on the forms fixture's page C showed a box's
text as "Fictional lab line: press the button to continue.Allow". The line
and the button's label ran together. On `c13` the box's text included a
line hidden with `display: none`, with nothing to say it wasn't on screen,
and on `c12` the words drawn by `::after` weren't there. That's flag F25 in
`docs/integration-review.md`. The maintainer's call (2026-11-19): Inspect
Mode should keep showing hidden text. So the fault is that the panel
doesn't tell hidden text from what's on screen, and joins separate blocks.

**Why it needs a decision:** it changes extension files, which decision
0018 kept out of its steps (§8), and a fault found in a Brave check gets
its own flag, decision and branch, as F20 (0019), F21 (0020) and F24 (0021)
did.

---

## 1. What the panel does now

`profileOf()` in `inspect/element-observation.js` reads the element's text
as `textContent`, trimmed and cut at 200 characters. The panel shows it
under the tag, through `showElementText()` (decision 0019). "Under this
spot" labels each layer with the first 40 characters of its `textContent`
(`layersAt()` in `inspect/selection.js`).

`textContent` is every text node, in order, with nothing between them. So:
- text in separate blocks runs together when the markup has no space
  between them;
- text the page doesn't show (`display: none`, `visibility: hidden`, the
  `hidden` attribute) is included, unmarked;
- so is the source of a `<script>` or `<style>` inside the element.

The text stays in the content script: the worker is sent only the tag name
(`forWorker()` in `inspect/inspect-analysis.js`).

## 2. What was measured

**Sources.** MDN's `HTMLElement.innerText` (last modified 2025-10-28): it
"represents the rendered text content of a node and its descendants", and
"ignores hidden elements"; "If the element itself is not being rendered
… the returned value is the same as the `Node.textContent` property". MDN's
`Element.checkVisibility()` (last modified 2026-06-18): it returns `false`
when "The element doesn't have an associated box, for example because the
CSS `display` property is set to `none` or `contents`", or when its
`content-visibility` is `hidden`. With `visibilityProperty: true` it also
returns `false` when "the element is invisible due to the value of its
`visibility` property". Neither page says how `innerText` treats
`::before`, `::after`, `<script>` or `<style>`, so those were measured.

**Measured, 2026-11-19,** in a throwaway headless Brave (Chrome/156.0.8078.74,
its own profile and port, no extension), on a scratch page of 18 boxes and
on the forms fixture's `c1`, `c12` and `c13`. Whitespace is collapsed in
the table. "Hidden" is the method of §3: a piece of text counts as shown
when it has boxes on the page and the nearest element above it that has a
box of its own passes `checkVisibility({ visibilityProperty: true })`.

| The box holds | `textContent` | `innerText` | Hidden (§3) |
| --- | --- | --- | --- |
| a line, then a button | "Line one.Allow" | "Line one. Allow" | none |
| a line with `display: none` | both lines | the shown line | the hidden line |
| a line with `visibility: hidden` | both | the shown line | the hidden line |
| a line with the `hidden` attribute | both | the shown line | the hidden line |
| a line inside `content-visibility: hidden` | both | the shown line | the hidden line |
| a closed `<details>` | summary and contents | the summary | the contents |
| a line nested in a `display: none` block | both | the shown line | the nested line |
| text in a `display: contents` span | the text | the text | none |
| a line at opacity 0, at font size 0, off screen, screen-reader-only, or `aria-hidden` | both | both | none |
| a `<script>` and a `<style>` | the code and the rules | the shown line | none (left out) |
| a `<noscript>`, a `<template>` | the noscript's text; not the template's | the shown line | none (left out) |
| a `<textarea>` with default text | its default text | the shown line | none (left out) |
| a line with `::after` text | without the `::after` words | without them | none |
| forms fixture `c1`'s box | "…to continue.Allow" | "…to continue. Allow" | none |
| forms fixture `c13`'s box | the hidden line and "Allow" | "Allow" | the hidden line |

So the method finds exactly what `innerText` leaves out, apart from what it
leaves out on purpose. Two simpler methods didn't:
- **boxes alone** missed `content-visibility: hidden` and a closed
  `<details>`: their text still has boxes;
- **`checkVisibility()` on the text's parent alone** called the
  `display: contents` text hidden, though it's on screen.

**Cost,** on an element of 20,000 paragraphs with nothing hidden (three
runs): `innerText` 3 to 5 ms; the walk, stopped at 2,000 pieces of text, 12
to 16 ms. Once per selection.

## 3. The change

All in `inspect/element-observation.js`, `inspect/selection.js` and
`inspect/panel.js`:

1. **The element's text is its visible text:** `innerText`, read through
   `HTMLElement.prototype` (a form's controls can hide its own members, as
   the Allow check already guards against), with each run of whitespace
   made one space, cut at 200 characters as now. An element that isn't
   HTML (an SVG one has no `innerText`) keeps `textContent`.
2. **Its hidden text, separately.** Walk the element's text nodes in order.
   A piece of text is hidden when it has no boxes on the page (a range over
   it has no client rects), or when the nearest element above it that has
   a box of its own (stepping past `display: contents`) fails
   `checkVisibility({ visibilityProperty: true })`. Left out on purpose:
   text inside `<script>`, `<style>`, `<noscript>`, `<template>`,
   `<textarea>` and `<select>` (code, and a field's text, which isn't page
   text in this sense). Stop after 2,000 pieces of text, the Allow check's
   own limit, and keep the first 200 characters. Every read goes through a
   prototype, as the scanners' do.
3. **The panel,** in the Element section, under the visible text, and only
   when there is hidden text:
   - "Hidden on the page:" and the hidden text, through
     `showElementText()`, with "…" when it was cut;
   - the note: "The page holds this text, but the browser doesn't show it."
   - When the walk stopped at its limit, one more note: "WebSentinel looked
     for hidden text in the first 2,000 pieces of text here only." So no
     hidden line never reads as "nothing hidden" when the walk stopped.
4. **"Under this spot"** labels each layer with its visible text too, 40
   characters as now, and no hidden text: the list names layers, it
   doesn't describe them.

What still counts as shown: text at opacity 0, at font size 0, off screen
or screen-reader-only. The browser draws it, though a person may not see
it, so it stays in the visible text with nothing to mark it. That's where
the browser's own `innerText` draws the line, and going past it would mean
guessing at what a person perceives.

## 4. Hard boundaries

1. **Secrets:** no field's value is read. A `<textarea>`'s text is left
   out, and an `<input>` holds no text. Typed text isn't a text node.
2. **Local only:** the text is shown in the panel and goes nowhere else.
   The worker still receives only the tag name, and the activity record
   only labels (decision 0013). Nothing is stored.
3. **No permission** and no manifest change.
4. **Claims:** the note says what the browser does with the text ("doesn't
   show it"), not why the page hides it, and not that hidden text is a
   sign of anything.

## 5. Testing

- **Node,** with the fake DOM given what the browser would say: a text
  node's boxes, an element's `checkVisibility()` and its `display`. The
  Inspect fixture (`inspect-cases.js`) gains one case per row of the table
  in §2, each predicting what the panel shows and what it must not, with
  the predictions hashed before the first run. Its page builds them for the
  Brave check.
- **The existing fixtures:** every prediction of an element's text is
  rerun. Where blocks ran together the text changes; the build lists each
  change before running the tests, and no other may change.
- **Mutation checks,** each predicted first: boxes only; `checkVisibility()`
  only; no step past `display: contents`; `visibilityProperty` off; the
  left-out list removed; no limit; `textContent` back for the visible
  text.
- **Brave,** after reloading WebSentinel: Inspect Mode on the new Inspect
  fixture cases, and on the forms fixture's `c1`, `c12` and `c13` boxes. On
  `c1` the text should read "…to continue. Allow"; on `c13`, "Allow", and
  "Hidden on the page: Fictional lab line: press the button to continue."
  with the note; on `c12`, "Fictional lab line: Allow" and no hidden line
  (§6).

## 6. Alternatives

- **B, keep `textContent` and add a note** that some of it isn't shown. It
  doesn't say which part, and separate blocks still run together.
- **C, visible text only.** Simplest, and it drops what the maintainer
  asked to keep.
- **D, one line with the hidden text marked inline,** in brackets. It keeps
  the order, but brackets can be page text too, and one long line is harder
  to read than two.
- **E, either measured method alone** (boxes, or `checkVisibility()` on the
  parent): wrong for `content-visibility: hidden` and a closed `<details>`,
  or for `display: contents` (§2).
- **F, also show text drawn by CSS** (`::before`, `::after`). A person sees
  it already, so the panel adds little, and the content is often counters,
  quotes or icon-font glyphs. It would mean a computed style read for every
  element inside the selected one.

## 7. Still out of scope

- Text drawn by CSS (F's reason). F25's third part stays noted, not planned.
- Hidden text in the page scan or in any finding: no rule reads it, and
  none is proposed.
- The full report and saved reports: they don't show an element's text.

---

## Build notes, 2026-11-19

- **`inspect/selection.js`** gains `visibleTextOf()`: `innerText` through
  `HTMLElement.prototype`, each run of ASCII whitespace made one space, and
  `textContent` for an element that isn't HTML. "Under this spot" labels
  each layer with it. It sits here because this file loads before the
  observation, which uses it too.
- **`inspect/element-observation.js`:** the profile's `text` is the visible
  text, and three fields are added: `hiddenText`, `isHiddenTextTruncated`
  and `hiddenTextLimitReached`, from the walk of §3. Pieces of hidden text
  are joined with a space, so a word split across two elements shows one.
  The profile still stays in the content script: the worker gets the tag
  name only.
- **`inspect/panel.js`:** "Hidden on the page:" and the text, set off by a
  thin rule on its left, then the note; the limit note when the walk
  stopped; the codes note once for both texts (decision 0019).
- **The fake DOM** (`tests/helpers/content-script-sandbox.js`) draws from
  the CSS facts a fake declares: `display: none` or `hidden`, `<script>`,
  `<style>`, `<noscript>` and `<template>` (the browser's own stylesheet
  sets them to `display: none`), `visibility`, `display: contents`,
  `content-visibility: hidden` and a closed `<details>`. Its `innerText`,
  a text node's client rects and `checkVisibility()` follow §2's table.
  The Inspect fixture's builder reads those facts from a case's `style` and
  `hidden` attributes, which the page gives the browser as they are. Three
  test files' fakes (`inspect-page`, `inspect-analysis`, `inspect-panel`)
  carried their text only as `textContent`, so each now gives the same text
  as visible text too.
- **The Inspect fixture** gains 13 cases, one per row of §2: `text-blocks`,
  `hidden-display-none`, `hidden-visibility`, `hidden-attribute`,
  `content-visibility`, `closed-details`, `nested-hidden`,
  `display-contents`, `drawn-unseen`, `script-and-style`,
  `textarea-default`, `long-hidden` and `many-pieces`. Each is a shaded
  box, pressed at its edge, and predicts the visible text, the hidden text
  and what the panel shows or mustn't. The page says where to press.
- **Predictions,** written before the extension changed and hashed
  (`inspect-cases.js` `fa69c67d…`, the list of least certain `8112236e…`,
  12:25 UTC). Existing expectations were predicted not to change: each
  inspected element's and layer's text was compared in the fake DOM, and
  only the controls fixture's c6 and c7 cards and the page body differ,
  none of them inspected or listed. What held, and what didn't:
  - 1483 of the first 1487 tests passed;
  - **one prediction was wrong:** `long-hidden`'s panel line. I predicted
    "…line. …"; the panel trims the space at the cut before its "…"
    (`showElementText()`, decision 0019), so it reads "…line.…". The code
    is right; the expectation was corrected after the run, with a comment
    saying so. The hashed file keeps the original;
  - **three were the build's own:** `tests/inspect-panel.test.js`'s fakes
    had no visible text (its layer and element-text tests, 3). My
    comparison of existing expectations hadn't covered that file. Its
    expected text didn't change.
  - After those fixes, and the fake's own `display: none` tags (added
    before the mutation checks, to model the browser; no test changed),
    1487 pass.
- **Tests:** 1487 pass (1473 before, 14 new). Mutation checks on a scratch
  copy, predictions hashed first (`e14491e5…`, 12:28 UTC): 10 of 11
  caught, each failing exactly the predicted tests, among them boxes only
  (`content-visibility`, `closed-details`, `hidden-visibility`), no step
  past `display: contents`, visibility unchecked, code and fields not left
  out, no limit, `textContent` back (11 cases), the hidden line or the
  limit note not shown, a cut not marked, and line breaks kept (the forms
  fixture's 28 form aims). The one survivor was predicted:
  `checkVisibility()` alone, without the box check. It's equivalent in the
  fake and in every case measured in Brave (below), and the box check stays,
  as §3 has it.
- **A page-only check with the real code,** not the smoke test. The
  extension's content-script files, in the manifest's order, loaded into an
  isolated world of a throwaway headless Brave 156.1.98.62 (Chrome
  156.0.8078.74; its own profile and port, a stub `chrome`, no extension),
  on the fixture pages from the maintainer's running server, which it
  didn't touch. `observeSelection()` on each new case's box gave the
  predicted visible text, hidden text and flags in 13 of 13. On the forms
  fixture's boxes: `c1` "Fictional lab line: press the button to continue.
  Allow", `c12` "Fictional lab line: Allow" with no hidden text, and `c13`
  "Allow" with "Fictional lab line: press the button to continue." hidden,
  as §5 predicts. The same files with the box check removed gave the same
  13 of 13.
- **The Brave check, 2026-11-19,** passed (`docs/phases.md`), after
  WebSentinel was reloaded: all 13 new Inspect fixture cases, pressed at
  their boxes' edges, showed the predicted text, hidden line, notes and
  limit note, and the page's own handlers saw none of the presses. On the
  forms fixture's boxes, `c1` read "…to continue. Allow", `c12` "Fictional
  lab line: Allow" with no hidden line, and `c13` "Allow" with the hidden
  line and its note. On the controls fixture's `c7`, "Under this spot"
  still listed `<a>` and `<button> ×`. F25 is resolved, apart from
  CSS-drawn text, which stays out (§6 F).
- **Not verified:** Chrome; a selected element that isn't HTML (an SVG
  one); a page with `content-visibility: auto`.
