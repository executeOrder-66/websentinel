# WebSentinel — The Settings Page in Cards (F17)

**Date:** 2026-11-28
**Status:** Accepted 2026-11-28 by the maintainer ("build option A but the
Downloads status (Off/On) must not end with a period"): option A, with the
download state reading "On" or "Off" (§2a). Next in decision 0034 §5's
order after F10; the maintainer had asked for it ("commit and format
settings page").

**What's open.** Flag F17 in `docs/integration-review.md`: "The settings
page is plain: the blocked list and the other options aren't visually set
apart. *Decision:* a styling pass, in a later phase."

**Why it needs a decision:** it changes how a page looks, and its markup.

---

## 1. The page now

`settings/settings.html` with `settings.css` and the warning page's
stylesheet, whose palette it shares (light and dark). Screenshotted
2026-11-28 in headed Brave 1.98.62 with two example sites listed, at 900
pixels wide (`before-light.png`, `before-dark.png` in the session's scratch
space, `d0042/`):
- "Blocked sites" (an explanation, the Site field and Add, the list, then a
  framed choice, "When you open a blocked site") and "Downloads" (two
  paragraphs, the state, the button) run on as one column of headings and
  paragraphs;
- the choice's frame is the only boxed thing, so it looks like a section of
  its own rather than part of blocked sites;
- the downloads state is a bare "Off." between paragraphs and the button.

## 2. The change, and the choice

The maintainer asked for more colour, "attractive blue or something for
buttons", and a page that looks "more professional and visually
appealing" (2026-11-28). Option A is that, mocked in a scratch copy and
screenshotted in light and dark (`mock-b-light.png`, `mock-b-dark.png` in
`d0042/`):

- **A (recommended): a header band, each setting in a card, and blue for
  actions.**
  - **Its own stylesheet and palette,** light and dark, no longer the
    warning page's (which keeps its own). The blue is the dashboard's
    (`#0b5cad` light, `#8ab8ee` dark), so the extension's pages share one
    accent.
  - **A header band** with a blue top edge, a small blue mark and
    "WebSentinel", and the "Settings" heading.
  - **"Blocked sites" and "Downloads" each a card:** a `<section>` named by
    its heading (`aria-labelledby`), white (dark grey in dark mode), with a
    border, rounded corners and a soft shadow, on a light grey page.
  - **Buttons:** Add and the download button filled blue; Remove outlined,
    with a blue hover; blue focus rings.
  - **The list** in a rounded box with lines between rows; **the choice** for
    a blocked site under a dividing line, each answer a row to pick, the
    chosen one tinted blue; **the download state** ("Off.", "On.") a blue
    pill beside its button; **messages** ("Added.") in a blue box.
  - **Contrast,** measured on the palette (WCAG 2 ratio): every text pair is
    6.67:1 or more (white on the blue buttons 6.67, muted text 7.61, dark
    mode's lowest 7.67), over AA's 4.5:1. The Site field's edge is darker
    than the page's other lines, 3.61:1 light and 4.94:1 dark, to meet the
    3:1 a field's boundary needs (WCAG 1.4.11); it was 1.39:1 in the
    mock's first version, and the current page's grey is under 3:1 too.
- **B: cards only,** in the warning page's greys, as first mocked
  (`mock-a-light.png`, `mock-a-dark.png`): no colour added.

**2a. The download state, as the maintainer asked.** The state reads "On"
or "Off", with no period, as the dashboard's "Download checks" row already
does, in a pill, green for On and grey for Off (the word still says it, so
colour isn't the only sign; contrast 6.70:1 or more in both modes). The
rest of each sentence moves to a note line under the button, unchanged:
"WebSentinel checks each download when it finishes." when on, "The browser
didn't grant the permission." after a declined prompt, and "WebSentinel
couldn't change this. Try again." when a change fails, which now leaves the
pill at the state it was in. If the state can't be read at all, the pill is
hidden and the note says so. A new paragraph holds the note
(`downloads-note`, a status like the state's). The popup's own line ("Off.
Turn it on in settings ...") is a sentence on another page and isn't
changed.

**2b. After the maintainer's first look** (2026-11-28, from screenshots of
the built page): "instead of "Added." and "Removed." use "Added <sitename>
to block list." and "Removed <sitename> from block list."", and "add a
color scheme or an appropriate emoji to the sites in the block list so they
visually communicate that they're blocked sites". So:
- the messages name the site: "Added lab.example to block list." and
  "Removed lab.example from block list.";
- each listed site sits in a light red row with a red edge, and a red
  no-entry mark, a circle with a slash, before its name. The mark is drawn
  in CSS rather than an emoji: an emoji is drawn by each system's own font,
  so it looks different on each, and a screen reader reads its name before
  every site; the drawn mark has no text, and the heading already says what
  the list is. Contrast: the mark 6.05:1 on its row in light and 5.73:1 in
  dark (3:1 needed for a graphic that means something, WCAG 1.4.11), the
  site's name 15.23:1 and 13.44:1, Remove's blue 6.14:1 and 7.73:1;
- after the maintainer's second look, "Write "Saved" instead of "Saved."":
  the choice's message is the one word "Saved", as the state's "On" and
  "Off" are; the sentences ("Added ... to block list.", the refusals) keep
  their periods.

**Unchanged under either, but for 2a and 2b:** every word, id and script, so the page's
behaviour and its tests (`tests/settings-page.test.js`,
`tests/download-setting.test.js`) don't change; the content security
policy, since only the page's own stylesheet changes
(`tests/page-policy.test.js`). Under A the page links `settings.css`
alone.

## 3. Hard boundaries

No change to any of the four: it's layout. Nothing is read, sent,
permitted or claimed differently.

## 4. Testing

- **Node:** a test that each setting is a `section` with the `card` class
  named by its heading, that the choice and the list are in the
  blocked-sites card and the download controls in the other, that the page
  links its own stylesheet only, and that the palette's text pairs and the
  field's edge meet the ratios above (computed from the stylesheet's
  colours); the existing settings tests, unchanged.
- **Predictions hashed first,** and a control on `main`'s files.
- **Brave:** the page in light and dark, adding and removing a site, the
  choice, and the download button, as before.

## 5. Not in it

- The wording, including the downloads state's "Off." and "On.".
- The dashboard's and the popup's styles, and the warning page's.
- F33, next in decision 0034 §5's order.

## Build notes, 2026-11-28

- **As §2 A and §2a:** `settings/settings.html` has the header band and the
  two cards, links `settings.css` only, and gains `downloads-note`;
  `settings/settings.css` is the mock's, with roomier list rows and the two
  state pills; `settings/download-setting.js` writes "On" or "Off" to the
  pill with `data-state`, and the rest to the note. A failed change no
  longer overwrites the state; a state that can't be read hides the pill.
  `tests/fixtures/download-page.html`'s step that quoted the old state now
  says "On", in a green pill, with the sentence under the button.
- **Tests:** 8 new: `tests/settings-style.test.js` (6: the cards and what's
  in each, the header band, one stylesheet and no inline style, the
  stylesheet's rules, every text pair at 4.5:1 or more and the field's edge
  at 3:1, light and dark, computed from the stylesheet's own colours) and 2
  in `tests/download-setting.test.js` (a state that can't be read, and no
  state word ending in a period), whose other tests now check the word, the
  pill's kind and the note.
- **Predictions,** hashed before the first run of the tests (SHA-256
  beginning `0f0be844`, 2026-11-28 21:15 UTC); the page had been mocked
  and its contrast computed before:
  - **with the change:** all passed, 1884, not the predicted 1885: I
    counted 7 tests in the new file, which has 6;
  - **positive control** (`main`'s whole tree, this branch's tests): the
    predicted tests failed, 11 with the right count, and nothing else;
  - **mutation checks,** each on a scratch copy: 8 of 8 caught, each by
    exactly the predicted tests.
- **Screenshotted** from the built extension in headed Brave, light and
  dark (`built-light.png`, `built-dark.png` in `d0042/`): as the mock, with
  the grey "Off" pill. The green "On" pill needs the browser's permission
  prompt, so it's the Brave check's.
- **§2b, built the same day:** the named messages (`settings/settings.js`)
  and the red rows and mark (`settings/settings.css`); 2 more tests in
  `tests/settings-style.test.js` (the rows and the mark, and the mark's
  contrast) and the two messages in `tests/settings-page.test.js`.
  Predictions hashed first (SHA-256 beginning `7947bfa0`, 21:33 UTC): 1886
  of 1886 pass, as predicted; 4 of 4 mutants caught by exactly the
  predicted tests (each message back to "Added." or "Removed.", the row's
  tint removed, a dark mark at 1.6:1). Screenshotted from the built page,
  light and dark (`built2-light.png`, `built2-dark.png`).
- **Not verified:** the Brave check of §2b; dark mode, the choice, turning
  the checks off and a declined prompt in a browser; Chrome.

## Brave check, 2026-11-28

By the maintainer, in Brave with this branch's extension reloaded, light and
dark, from screenshots (two rounds: the first before §2b, the second after):
- **The look:** the blue band and mark, the two cards with their shadows,
  blue Add and download buttons, outlined Remove, in both modes; the Site
  field's blue focus ring and a Remove's hover showed in dark mode.
- **Blocked sites:** "Added example.com to block list." and "Removed
  example.com from block list." in the blue box; each listed site on a red
  row with the drawn no-entry mark, in both modes; the invalid entry
  `https://x` gave "That isn't a site name WebSentinel can use. ...";
  "Stop it, with only an option to go back" turned blue with "Saved.", and
  the first answer again the same.
- **Downloads:** "On" in a green pill, "Turn off download checks" and
  "WebSentinel checks each download when it finishes." under it; turned off,
  "Off" in grey and no note; in both modes.
- **Changed after the check:** the choice's message is now "Saved", with no
  period, as the maintainer asked from these screenshots; checked by the
  Node test, not seen in Brave.
- **Not seen:** a declined prompt; Chrome.
