# WebSentinel — Page Text on WebSentinel's Own Pages (F20)

**Date:** 2026-11-05
**Status:** Accepted 2026-11-05 by the maintainer ("approve"), as drafted.

**What was found.** In decision 0018's Brave check (2026-11-05), the full
report page showed one of the scan-report fixture's reasons as:

> The suggested file name "report"fdp. eht hguoht ,rellatsni ro margorp a si
> hcihw ,"exe." ni sdne "exe.fdp.doc .tnemucod a ekil kool ti sekam ti erofeb

The file name holds a right-to-left override (U+202E). Everything after it
on that line, WebSentinel's own words included, is drawn backwards. On the
same page, the Cyrillic lookalike name shows as a plain "paypal.pdf.exe",
and the terminal escape is invisible. The saved reports write all three as
codes (decision 0015 §3), but the page doesn't. That's flag F20 in
`docs/integration-review.md`.

**Why it needs a decision:**
- it changes what two extension pages show, which decision 0018 kept out
  (§8);
- decision 0015 chose codes for the saved reports only.

---

## 1. Why `textContent` isn't enough here

Every page text on our pages already goes in with `textContent`, as Lesson
10.9.2 §3 ("The Element Section") does. So no page text can become markup.
Direction is a separate problem:
- Unicode's bidirectional algorithm (UAX #9) says an RLO forces "following
  characters to be treated as strong right-to-left characters". Its scope
  ends at a matching PDF, or at the end of the paragraph (rule X8): "All
  explicit directional embeddings, overrides and isolates are completely
  terminated at the end of each paragraph."
- A reason is one `<li>`, so one paragraph. The page's file name sits in
  the middle of our sentence, and the override runs to the end of it.
- UAX #9 §2.2 says overrides "are to be avoided wherever possible, because
  of security concerns." MITRE ATT&CK lists the trick as T1036.002,
  "Right-to-Left Override" (decision 0015 §2).

**Hidden characters work the same way.** A zero-width space or a terminal
escape shows as nothing, and a lookalike letter shows as the letter it
imitates. The text is safe as markup and still misleading as text.

---

## 2. Where page text reaches WebSentinel's pages

Checked against the code on 2026-11-05:

| Page | Page text shown | Affected |
| --- | --- | --- |
| Full report page (`report/report.js`), reasons | file names: the `download` attribute as written, or the address's last segment, decoded (`fileNameFromPath()`) | **Yes** |
| Inspect panel (`inspect/panel.js`), reasons | the same rules, run on one element | **Yes** |
| Inspect panel, "Element" | the first 200 characters of the element's text (Lesson 10.8.1 §4, "Identity, Content, and Why Labels Aren't Evidence") | **Yes** |
| Inspect panel, "Under this spot" | each layer's first 40 characters of text | **Yes** |
| Popup | no reasons, apart from the Downloads section's, which name only extensions from the file-type table | No |
| Dashboard | counts and fixed labels; the Page Scan Report preview is already prepared text | No |
| Hostnames and addresses: popup, report heading, panel destination, warning page, settings | made by the browser's URL parser, which writes a hostname in ASCII (punycode) and percent-encodes a path | No |
| Every other rule's reasons | hostnames, ports, protocols, measured values and fixed labels. The mismatch rule's quoted host matches an ASCII-only pattern | No |

So the file names in reasons are the only page text inside our own
sentences. The panel's element and layer text stand alone.

---

## 3. The design

1. **Reasons, on the full report page and in the panel.** Every character
   outside printable ASCII is written as its code, as the saved reports do.
   Runs of ASCII whitespace become one space first. The fixture's three
   names would read:
   - `report[U+202E]cod.pdf.exe`
   - `p[U+0430]ypal.pdf.exe`
   - `[U+001B][31mred.pdf.exe`

   So the rest of the sentence reads forwards, and the page and the saved
   report say the same thing. Two of decision 0015's steps are left out:
   - no defanging, because nothing on these pages becomes a link;
   - no cut, because the full report page shows reasons whole, as now.
2. **The panel's element and layer text.** Only characters that don't show
   as themselves, or that change the direction of text, are written as
   codes. That's Unicode's categories Cc (controls), Cf (format), Zl and Zp
   (line and paragraph separators), Co (private use), Cn (unassigned) and
   Cs (lone surrogates), plus every Default_Ignorable_Code_Point. Measured
   in V8 12.4 on 2026-11-05:
   - this set catches U+202E, U+2067, U+200F, U+061C, U+200B, U+200D,
     U+00AD, U+FEFF, U+2028, U+001B, U+FE0F, U+3164, U+E000 and a lone
     U+D800;
   - it leaves Cyrillic, CJK and Hebrew letters, é, U+00A0 and U+3000
     as they are.

   **Why it differs from reasons:** this text identifies the element as
   the page shows it, and a page in Greek or Japanese should still be
   readable in the panel. A reason is evidence, where a lookalike letter
   is the trick itself.
3. **A note, only when a code was written:**
   - under reasons: "Characters outside plain ASCII are written as their
     Unicode code point, so hidden and lookalike characters show." That's
     the saved reports' sentence, word for word;
   - under the panel's element or layer text: "Characters that don't
     show, or that change the direction of text, are written as their
     Unicode code point."
4. **Where the code goes:** two small functions in `popup/presentation.js`.
   That classic script is already loaded by the report page and by the
   content scripts before `inspect/panel.js`.
   - **The code format** is `models/page-text.js`'s (`[U+202E]`, at least
     four uppercase digits). That file is a module and can't be loaded by
     either page, so a test holds the two to the same output.
   - **New names** must not clash in the content scripts' one scope
     (`docs/integration-review.md`).

---

## 4. Hard boundaries, data and permissions

1. **Secrets:** no change. Nothing new is read from a page.
2. **Local only:** nothing is sent.
3. **Minimum data and permissions:**
   - no permission is added;
   - nothing stored changes, because the coding happens only when a page
     is drawn;
   - no new file.
4. **Claims:** the two notes say how text is written, not what it means.

---

## 5. Testing

- **The two functions:**
  - each character measured in §3;
  - ASCII left unchanged;
  - an astral character as `[U+1F600]`;
  - a lone surrogate;
  - on text with no dot, `@`, "http" or cut, the same output as
    `preparePageText()`.
- **The full report page** (`tests/report.test.js`): reasons with U+202E, a
  lookalike and an escape are drawn with codes and the note. ASCII reasons
  are unchanged, with no note.
- **The panel** (`tests/inspect-panel.test.js`):
  - reasons are coded the same way;
  - element and layer text keep a Cyrillic letter and code U+202E and
    U+200B;
  - each note shows only when needed.
- **Fixtures,** with each character written as an escape or an entity,
  never raw. The tool layer has written a raw U+202E before (decision
  0015's build notes).
  - `scan-report-page.html`: predictions for the full report page's
    three names;
  - `inspect-page.html`: one new case, a link whose text holds U+202E and
    a zero-width space, with a lookalike in its `download` name.
- **Mutation checks:**
  - reasons drawn raw, on each page;
  - element text drawn raw;
  - Bidi controls or Default_Ignorable left out of the set;
  - a note shown always, or never.
- **Brave:**
  - the scan-report fixture's full report page, with the three names;
  - the Inspect page's new case, in the panel.

---

## 6. Alternatives

- **B, only hidden and direction characters, everywhere.** The lookalike
  file name would still read "paypal", and the page and the saved report
  would differ.
- **C, every non-ASCII character, everywhere.** Simplest, but the panel's
  element text on a page in another script would be all codes.
- **D, strip the characters,** as the course's MVP Scope Decisions
  suggests for a file name ("strip control and bidi characters"). The line
  would read correctly, but the evidence would be gone. Decision 0008
  keeps evidence.
- **E, isolate with CSS** (`unicode-bidi: isolate`, or `<bdi>`). UAX #9
  §2.4: inside an isolate, text "has no effect on the ordering of the text
  outside it". But the override sits inside our sentence, so our words
  after it share its isolate. Isolating the file name alone needs the
  reasons split into our words and page text in every rule, which is
  decision 0015's alternative A.
- **F, wrap the name in the rule,** with FSI and PDI (U+2068, U+2069).
  That changes the stored reasons, and the saved reports would show two
  more codes.

---

## 7. Still out of scope

- **A page writing its own words into a file name,** for example a quote
  mark followed by a sentence that reads like WebSentinel's. That's the
  same in the saved reports, and it needs reasons split from page text
  (alternative E).
- **A finding for a lookalike or hidden character.** That's a detection
  change.
- **Length:** a code is up to 9 characters, so a coded reason is longer.
  The full report page shows reasons whole, as now.
- The register's other flags.

---

## Build notes, 2026-11-05

- **`popup/presentation.js`** gained:
  - `showReason()` and `showElementText()`, each returning `{ text,
    coded }`;
  - their shared code writer, and the set as one regular expression;
  - the two notes.

  ASCII whitespace runs become one space in both, so a line break in an
  element's text isn't written as `[U+000A]`.
- **The full report page** puts its note last in the Findings section.
  **The panel** puts each note at the end of its own section: Element,
  "Under this spot", or "What WebSentinel found".
- **No name clashes:** none of the 25 isolated-world files repeats a
  top-level name, recounted after the change.
- **The tests' hidden characters are built from code points**
  (`String.fromCodePoint`). The fixtures write them as `\u` escapes,
  through a script. A scan of every changed file found none written raw.
- **The saved reports' codes, for every character:** across all 65,536
  BMP code points (but `.` and `@`) and three astral ones, `showReason()`
  writes what `preparePageText()` writes.
- **Three characters added to the set's test,** each found in only one
  category: U+FFF9 (Cf), U+2029 (Zp), and U+FDD0, a noncharacter that
  stays unassigned (Cn). Without them, leaving Cf, Zp or Cn out of the set
  would have gone unnoticed.
- **`tests/helpers/report-page.js`:** the report page's vm loader, moved
  out of `tests/report.test.js` so the scan-report fixture's test renders
  the page too.
- **Tests:** 929 pass. Mutation checks: 21 of 21 caught.
  - for both pages: reasons drawn raw, and each note shown always or never;
  - for the panel: element or layer text drawn raw;
  - each category, the bidi controls and Default_Ignorable left out of
    the set in turn;
  - reasons coded with the panel's narrower set;
  - no whitespace collapse, no padding, and the element text's flag never
    set.
- **The Brave check, 2026-11-05,** passed (`docs/phases.md`):
  - the full report page's three names were shown as codes, each sentence
    reading forwards, with the note;
  - the panel showed `Get the re[U+202E]port[U+200B]` and
    `p[U+0430]ypal.pdf.exe`, each with its note;
  - ordinary cases showed neither note.

---

## Sources

- **Unicode Standard Annex #9,** "Unicode Bidirectional Algorithm": §2.2
  ("Explicit Directional Overrides"), §2.4 ("Explicit Directional
  Isolates"), rule X8.
- **MDN,** "Unicode character class escape": `\p{…}` is "only supported
  in Unicode-aware mode", and binary properties are those of ECMAScript's
  table. The categories and properties in §3 were measured in Node 22.16
  (V8 12.4) on 2026-11-05.
- **The curriculum:**
  - Lesson 10.9.2 §3 ("The Element Section");
  - Lesson 10.8.1 §4 ("Identity, Content, and Why Labels Aren't
    Evidence");
  - MVP Scope Decisions, "Hostile file names (Chrome's saved name, this
    platform only)".
- **This repository:** decisions 0008 and 0015 §3, and
  `models/page-text.js`. The renderers were read on 2026-11-05: the full
  report page, the panel, the popup's Downloads section and the
  dashboard's.
- **MITRE ATT&CK** T1036.002, "Right-to-Left Override".
- **Brave,** decision 0018's check, 2026-11-05.
