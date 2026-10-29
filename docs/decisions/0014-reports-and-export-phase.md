# WebSentinel — Reports and Export Phase

**Date:** 2026-10-27
**Status:** Accepted 2026-10-27 by the maintainer ("approved"), as
revised that day at the maintainer's request to add PDF as a third
format. Pages are A4.

It rests on Lessons 10.17.1 to 10.17.3 (the reporting system), read in
full 2026-10-27. No lesson covers PDF; §5a rests on the PDF
specification instead.
- **Lesson 10.17.1** made a report a piece of plain data with a fixed
  shape, and wrote three report builders.
- **Lesson 10.17.2** wrote each report as plain text and as Markdown, and
  showed it in the dashboard.
- **Lesson 10.17.3** let the person copy a report or save it as a file.

The lessons measured all three in Chromium 141. They are authoritative for
what they measured. They were written against stores this repository
doesn't have, and §3 says what follows from that. Nothing here has been
measured in Brave yet.

---

## 1. What it is

The dashboard shows what WebSentinel did when it was asked to (decision
0013). This phase lets the person take that away as a short text report:
- **two reports:**
  - **Session Activity,** covering every tab;
  - **Tab Activity,** covering one tab;
- **three formats:** plain text, Markdown and PDF. The PDF holds the
  same words, laid out on designed A4 pages (§5a);
- **a Reports section** in the dashboard, which shows the text exactly as
  it would be saved;
- **Copy report text** and **Save report file** buttons.

A report holds counts and fixed labels only, the same as the dashboard. It
never holds a page's address or title, any text from a page, a file name,
or anything the person typed. WebSentinel sends a report nowhere. Copying
or saving it is the person's own action, and the file stays on their
computer.

---

## 2. What the lessons measured, which this rests on

Chromium 141, headless:
- **The report model** (Lesson 10.17.1):
  - a report is `{ schemaVersion, kind, title, generatedAt, sections }`.
    A section has a heading, facts (a label and a count or short text),
    and notes;
  - one function builds a report. It rebuilds every field, reads each
    field once, and returns `null` for anything off-shape. It doesn't
    repair: a report with one field dropped looks complete;
  - **text is restricted to a few characters:** letters, digits, space and
    `. , : ' ( ) -`, starting with a letter or digit. No string that passes
    can open a tag, a code span, a link, a table cell or a heading. The
    lesson chose refusing over escaping: one format's escaping misses
    another's;
  - a getter or proxy that throws had escaped the function until it caught
    errors;
  - a canary placed in every stored field never reached a report.
- **The formats** (Lesson 10.17.2):
  - a formatter reads only the report object: not the stored data, the
    page, the clock or the locale;
  - **the one time printed is when the data was read,** as UTC built from
    the number, with a sentence saying what it's the time of. Eight runs
    across four time zones and two locales produced one hash;
  - plain text is ASCII, wrapped at 80 columns, with `\n` line ends;
  - in Markdown a note is an italic paragraph, because `1. text` at the
    start of a line opened a numbered list in a renderer;
  - **`www.example.com` passes the character list,** yet three of five
    Markdown renderers turned it into a link. So Markdown containing
    `www.` is refused;
  - the preview is text in a `<pre>`, never a rendered page;
  - a selection copied from the `<pre>` was one character short of the
    text. So the buttons use the string the preview was drawn from.
- **Export** (Lesson 10.17.3):
  - **`navigator.clipboard.writeText()` needed no permission** from an
    extension page, with or without `clipboardWrite`. It failed only when
    the document wasn't focused;
  - an `<a download>` link to a blob URL saved the exact text, and the
    page's `<meta>` policy didn't block it;
  - for a download started by an `<a download>` link,
    `byExtensionId` was absent. It was present for one started through
    `chrome.downloads.download()`;
  - without a skip, the lesson's download recorder recorded its own
    export, so saving a report changed the next report;
  - two presses 40 ms apart started two saves until a guard allowed one
    at a time.

**Read 2026-10-27:**
- **MDN, Clipboard API ("Security considerations"):** in Chromium,
  "Writing requires either the `clipboard-write` permission or transient
  activation." A click gives transient activation.
- **MDN, `<a>`:** "`download` only works for same-origin URLs,
  same-origin `blob:`, and `data:` schemes", and "`/` and `\` characters
  are converted to underscores".
- **MDN, the `blob:` scheme:** a blob URL's origin is "the origin of the
  creator of this URL", "stored in the URL itself".
- **Chrome, `chrome.downloads`:** `url` is "The absolute URL that this
  download initiated from, before any redirects", and `saveAs` needs the
  `downloads` permission like the rest of the API.
- **RFC 7763:** `text/markdown`. Its file extensions are ".md, .markdown",
  and "charset is REQUIRED".
- **The PDF 1.7 specification** (ISO 32000-1, Adobe's free copy, read
  through macOS's PDFKit):
  - **7.3.4.2, literal strings:** only "unbalanced parentheses" and "the
    backslash" need special treatment. `\(`, `\)` and `\\` escape them;
  - **7.5.2, the header:** "If a PDF file contains binary data … the
    header line shall be immediately followed by a comment line containing
    at least four binary characters". A file with no binary data needs
    none;
  - **7.5.4, the cross-reference table:** "Each entry shall be exactly 20
    bytes long", ending in "SP CR, SP LF, or CR LF";
  - **9.6.2.2, the standard 14 fonts,** Courier and Courier-Bold among
    them: "These fonts, or their font metrics and suitable substitution
    fonts, shall be available to the conforming reader." So no font is
    embedded;
  - **Table 111:** a standard font needs no width table, but "Beginning
    with PDF 1.5, the special treatment given to the standard 14 fonts is
    deprecated". So the file declares PDF 1.4.

---

## 3. Where this differs from the lessons, and why

| The lessons | Recommended here | Why |
| --- | --- | --- |
| Three reports: **Page Analysis**, Interaction Incident, Session Activity | **Two: Tab Activity and Session Activity** | The page report scopes a tab's events to its newest `page-loaded` event, which isn't recorded here (decision 0013 §3: recording it would be a log of browsing). So a report can't be limited to one page, and calling it a page report would claim what it can't show. The incident report reads navigation records, which don't exist here (decision 0013 §10) |
| The session report has navigation records, warning-page choices and a protection mode | **Activity, findings, download checks** | Those other records don't exist here. Blocked-site settings are left out: how many sites someone blocks is theirs to share, which is also why the lesson left out its hostname counts |
| No risk score | **The newest scan's own score,** as "25 out of 100", with a note | It's the score the popup showed for that scan, built from its own aggregated findings, which decision 0013 §3 also kept. "/" isn't in the character list |
| The character list without `"` | **The same, plus `"` on purpose, first character included** | A finding name uses it and starts with it: `"Allow" button next to "continue", "verify" or "download" wording`. The lesson removed `"` because nothing it wrote used one, not because it's unsafe. Outside link syntax, which needs `[` or `<`, it means nothing in Markdown |
| The character list without `;` | **Plus `;`, amended 2026-10-29** | Two of the popup's finding explanations, which the summaries reuse (§4a), contain one. It means nothing in plain text, PDF or Markdown |
| Save through `chrome.downloads.download()` with `saveAs: true` | **An `<a download>` link to a blob URL** | `downloads` is optional here (decision 0012 §4). Asking for "Manage your downloads" in order to save a text file would be a permission out of proportion to the job. The link needs none, and the browser saves the file as it saves other downloads |
| The recorder skips its own export by `byExtensionId` | **Download checks skip a blob URL whose origin is this extension's** | An `<a download>` link gives no `byExtensionId`. A blob URL carries its creator's origin, and a web page can't create one with this extension's origin |
| Five Markdown renderers used as test oracles | **Structural checks in Node, and a look in a Markdown preview during the Brave check** | Tests use Node's built-in runner, with no packages |
| Plain text and Markdown | **Plus PDF** (§5a) | The maintainer asked for it, 2026-10-27. Written by a small module of our own, with no library |
| Classic scripts sharing globals | **ES modules** | As decision 0013 |

**Kept from the lessons as they are:**
- a report as data; the model that refuses, never repairs, and reads each
  field once; text restricted to a few characters;
- builders that read only the dashboard's summaries, never a stored field;
- formatters that read only the report;
- the "Data read" line in UTC, with its sentence;
- text wrapped at 80 columns; Markdown with italic notes and the `www.`
  refusal;
- the preview as text;
- the choice kept outside the page's elements, focus keys, and
  announcements;
- buttons that use the string the preview was drawn from;
- fixed sentences only: no error text reaches the page;
- one save at a time, revoking the previous blob URL at the next save;
- the ASCII check before export;
- file names taken from two tables;
- no `clipboardWrite`, and no `execCommand` fallback;
- the buttons appear only when there's a report.

---

## 4. The reports

**Session Activity Report:**

| Section | Holds |
| --- | --- |
| Scope | Tabs with recorded activity, events held, and stored entries not recognised (when there are any) |
| Scans and inspections | Scans, elements inspected |
| Findings | Finding events, and one line per name and level ("Link text names a different site, Medium: 2"), with the not-a-count-of-problems note |
| Downloads | Download checks on or off. When on: the popup's count sentence, and download findings by name and level. Notes that a saved report isn't counted |
| What this report can't say | No page address, title, element text or file name is kept. Records are by tab, not page, and page loads aren't recorded. No advice |

**Tab Activity Report,** for one tab the person picks:

| Section | Holds |
| --- | --- |
| Scope | Tab number, events in this report. Notes that a tab's events can come from more than one page, and that older events were dropped when the list is full |
| Scan | Scans, then the newest scan's counts (parts of the page, links, buttons, forms, embedded frames) and its risk score out of 100, or "No scan recorded" |
| Inspections | Elements inspected, by kind and by destination |
| Findings | As in the session report, for this tab |
| What this report can't say | As above |

**Each report starts with its title** and "Data read: 2026-10-27 01:08:09
UTC", followed by "The time is when the dashboard last read what
WebSentinel keeps, not when anything in this report happened." No event
time appears, so a shared report doesn't say when anyone was browsing.

**Labels come from the tables that already exist:** finding names from
`popup/presentation.js`, and element and destination kinds from the
dashboard's reader. An unknown stored value reads "Other …", as on the
dashboard. **Every label the reports can use was checked** against the
character list plus `"`: 38 strings, and all pass. They are the finding
names, the dashboard reader's labels and the download sentences.

---

## 4a. Plain-language summaries (amended 2026-10-29)

**At the maintainer's request after the second Brave pass:** "Make the
reports and findings more reader-friendly. The findings seem too
technical. If possible, retain the technical language while adding
user-friendly summaries for each section of the report." Approved
2026-10-29 ("approve") from a sample of the tab report.

**Every technical line stays.** Plain text is added in three places:
1. **"In short"**, a new first section of three or four sentences about the
   whole report.
2. **A summary sentence** under each section's heading, from the same
   counts as its lines.
3. **For each kind of finding,** the popup's own plain explanation, as a
   note, for example: "Link text names a different site: Links that show
   one site and go to another can be used to trick people into trusting
   the wrong page."

**The sentences,** each built from counts and fixed words only:

| Where | Sentence |
| --- | --- |
| In short, session | "WebSentinel holds 1 scan and 2 inspections you asked for, in 1 tab." |
| In short, tab | "In this tab you ran 2 scans and inspected 3 elements." and "The newest scan's risk score was 25 out of 100." |
| In short, findings | "It found 1 kind of pattern worth a closer look, 3 times in all. The highest level was Medium." The level is said only when it's high, medium or low |
| In short, downloads | "Download checks flagged 1 file that didn't match its name or address.", only when one did |
| In short, last | "These are things worth a closer look, not proof of harm.", the popup's sentence, only when something was found |
| Scan | "The newest scan checked 59 parts of the page, including 3 links, 1 button, 0 forms and 0 embedded frames.", the dashboard timeline's wording |
| Inspections | "You inspected 3 elements: 1 button, 1 link and 1 other element. One of them goes to a different site." |
| Findings | "WebSentinel found 1 kind of pattern 3 times: 2 by scans and 1 by an inspection." |
| Downloads | "Download checks are on.", "… are off, so no download was checked." or "WebSentinel couldn't read its download checks." |
| Nothing found | "The activity record holds no finding. That doesn't mean a page is safe." |

**Where the sample changed in the build:**
- **"WebSentinel found none of the patterns it checks for"** became "The
  activity record holds no finding", which stays true after Clear
  activity, as Phase 20's check taught.
- **"1 kind of pattern was found 3 times"** became "WebSentinel found 1
  kind of pattern 3 times". A summary can't start with a digit (below).
- **The Inspections sentence says how many go to a different site, never
  "none".** A destination WebSentinel couldn't read may be one.

**The rules:**
- **The report model gains `summary`,** a list of up to six texts for each
  section. The schema version is now 2.
- **No summary starts with a digit.** It's set as a paragraph or a Markdown
  list item, where "1. text" would open a numbered list. The model refuses
  one.
- **How each format shows them:**
  - plain text: "In short" as "- " items, and a summary as an indented
    paragraph. Since the third Brave pass, facts are "- " items too and
    notes start "Note:", so a "-" always marks a list item. As first
    built, the notes had the "-" and the facts nothing, which the
    maintainer found confusing ("approve", 2026-10-29);
  - Markdown: a "- " list, and a paragraph. Facts were already "- " items,
    and notes, italic, now start "Note:" as in plain text;
  - PDF: "In short" as a light-blue box with a square bullet before each
    sentence, and a summary as a line of normal text above the table.

**Page breaks, amended too:** a section that fits on a page is never
split; it moves whole to the next page. A longer one breaks between rows,
and its heading repeats with "(continued)". The second Brave pass had
shown the last note of a report alone on page 2.

---

## 5. The Reports section, and export

**An eighth dashboard section, Reports:**
- **choices:** the report (Session or Tab), a tab picker listing only tabs
  with events, and the format (Plain text, Markdown or PDF);
- **the text,** in a `<pre>` inside a region that scrolls on its own;
- **Copy report text** and **Save report file,** drawn only when there's a
  report, with one fixed sentence about the last copy or save;
- **this notice:** "A report holds counts and fixed labels, never a page
  address, a page title, a file name or anything you typed. WebSentinel
  sends nothing anywhere. Copy puts the text on your clipboard, where
  other programs can read it. Save hands it to the browser, which saves it
  as it saves other downloads."

**The sentences:**

| When | Sentence |
| --- | --- |
| Copied | "Report text copied to the clipboard." |
| Copy failed | "The report text couldn't be copied. Click in this page and try again, or save it as a file." |
| Save started | "The browser was asked to save the report. It saves it as it saves other downloads, so it may ask you where." |
| Save failed | "The report couldn't be saved. Try again, or copy the text instead." |
| No tab has events | "No tab has anything in the activity record yet." |
| The chosen tab is gone | "The tab you chose has nothing in the activity record now, so another tab is shown." |

**The files:** `websentinel-session-activity` and
`websentinel-tab-activity`, each as `.txt`, `.md` or `.pdf`. The media
types are `text/plain;charset=utf-8`, `text/markdown;charset=utf-8` and
`application/pdf`. No tab number or date goes in a name. A second save of
the same name is renamed by the browser.

**Download checks** (`downloads/download-watch.js`): a download whose
address starts with `blob:chrome-extension://<this extension's id>/` is
skipped when it starts and when it finishes. It isn't counted or checked,
and no tab is asked about it. **The Downloads section** gains "A report
saved from the Reports section isn't counted here."

---

## 5a. The PDF

**Amended 2026-10-28, at the maintainer's request after the first Brave
pass ("make the PDF report visually attractive").** As first built, the
PDF set the plain text's lines in Courier. It now lays the same report out
as a designed page:
- **a blue band across the top** of the first page, holding
  "WebSentinel", the title and the "Data read" time, with the time's
  sentence in italic under it;
- **each section's heading** in blue over a thin grey rule;
- **its facts as a two-column table:** the label on the left, the value
  right-aligned in bold, and every other row shaded;
- **its notes** in grey italic beside a thin bar;
- **later pages** start with "WebSentinel" and the title over a rule;
- **every page ends with** "WebSentinel - <title>" and "Page n of m";
- **the colours are the dashboard's** light palette.

**What it is:**
- **the fonts are Helvetica, Helvetica-Bold and Helvetica-Oblique,**
  standard 14 fonts, which every PDF reader must have, so nothing is
  embedded;
- **text is measured to wrap it and right-align the values,** using
  Adobe's widths for these fonts. They come from Adobe's Core 14 AFM
  files, as Apache PDFBox ships them, read by glyph name for
  WinAnsiEncoding. All 95 printable ASCII widths matched macOS's Helvetica
  to within 1 unit, in both weights;
- **a word too long for its column is cut** across lines, rather than
  running off the page;
- **a heading is never left last on a page,** and a section that fits on
  a page is never split (§4a);
- **A4 pages,** with margins of about 2 cm;
- **PDF 1.4,** written by a small module of our own,
  `dashboard/report-pdf.js`, with no library.

**What it never holds:**
- no JavaScript, actions, links, forms, attachments, images or
  encryption. The writer has no code that could produce them, and a test
  checks the bytes for each one's PDF name (`/JavaScript`, `/JS`,
  `/OpenAction`, `/AA`, `/Launch`, `/URI`, `/SubmitForm`, `/AcroForm`,
  `/Annots`, `/EmbeddedFile`, `/XObject`, `/Encrypt`);
- no date, author or producer. Its only metadata is the report's title
  and the language, English;
- no binary data. The file is printable ASCII and line feeds, uncompressed,
  so the same ASCII check as the other formats applies to it;
- no `www.`, refused as in Markdown. Some PDF readers make text that looks
  like an address into a link.
- no images: the band, the rules and the shading are filled rectangles
  and lines.

**The text going in:** each run of text is a PDF literal string. `(` and
`)` are escaped. `\` can't occur, because the character list refuses it.

**In the Reports section:**
- **the preview shows the plain text** for PDF too, since it holds the
  same words. The page's policy blocks embedding a PDF viewer, and should;
- **Copy copies the plain text,** and a note under the format says so;
- **Save writes the `.pdf`.**

**One limit, stated plainly:** the PDF isn't tagged. Its text is real
text, so it can be selected, searched and read aloud in order, but a
screen reader won't find headings in it. The `.txt` and `.md` remain the
formats for that.

---

## 6. Hard boundaries, data and permissions

1. **Secrets:** nothing typed is read, recorded or reported.
2. **Local only:**
   - WebSentinel sends nothing;
   - Copy and Save start only when the person presses them, and the file
     is written by the browser on their computer;
   - the dashboard's `connect-src 'none'` is unchanged.
3. **Minimum data and permissions:**
   - **no permission and no manifest change.** Neither `clipboardWrite`
     nor `downloads` is required;
   - reports hold what the dashboard already shows, minus the blocked-site
     settings, plus one time;
   - nothing new is stored. Reports are built when they're shown, and
     discarded.
4. **Claims:**
   - each report ends with what it can't say;
   - the findings note says the counts aren't a count of problems, and no
     finding doesn't mean safe;
   - the score is labelled as the newest scan's;
   - the save sentence says the browser was asked, not that a file was
     written.

---

## 7. Testing

**Unit tests (Node):**
- **The model:**
  - every character outside the list, at the start, middle and end of a
    label, value, heading and note (including `<`, `[`, `` ` ``, `|`,
    `*`, `_`, `#`, `!`, `/`, control characters, zero-width and lookalike
    letters), each with a clean twin that passes;
  - unknown keys, limits, unsafe numbers, bad times;
  - getters and proxies that throw, and getters that change between
    reads;
  - deep freeze.
- **The builders:**
  - hand-computed expected reports;
  - a canary in every stored field never reaches a report;
  - hostile tab ids, and a snapshot that isn't one;
  - the largest case the limits allow;
  - every emitted string passes the model.
- **The formats:**
  - expected text and Markdown, byte for byte;
  - ASCII, 80 columns, one final `\n`;
  - the time under several time zones gives one output;
  - `www.` refused in Markdown, printed in plain text;
  - no line of Markdown starts a block with report text.
- **The PDF:**
  - each cross-reference entry is 20 bytes and points at its object;
    `startxref` points at `xref`; the trailer's `/Size` is right;
  - pages split at the line limit, and "Page n of m" is right;
  - `(` and `)` escaped; printable ASCII only; the same bytes twice;
  - none of the forbidden names (§5a);
  - an independent reader: at build time, macOS's PDFKit opens each test
    PDF, and its page count and extracted text are compared with the
    plain text. Recorded in `docs/phases.md`. It isn't in the test suite,
    since it runs only on a Mac.
- **Export:**
  - the six names and three media types, all from the tables;
  - the ASCII check;
  - Copy's one `writeText` call, and `false` on any failure;
  - Save's link, the guard, and revoking at the next save.
- **Download checks:**
  - this extension's blob skipped;
  - another extension's blob, and a web page's, still checked.
- **The page:**
  - the section's states;
  - the buttons only with a report;
  - the sentence kept across a refresh and cleared by a new choice;
  - focus keys;
  - the buttons use the drawn string, not the page.
- **The static test:**
  - the clipboard, blobs and download links appear only in
    `dashboard-actions.js`;
  - no `readText` or `execCommand` anywhere.

**Mutation checks** on each guard, as for every phase.

**The fixture:** `tests/fixtures/report-page.html`, a page to scan and
inspect, with the expected report text for each step.

---

## 8. Open questions, settled by measurement in Brave

- **Copy:** does it work from a click in the dashboard with no prompt, and
  does the pasted text equal the preview?
- **Save:** under the page's policy, does the link save a file with the
  fixed name and the preview's exact text? Does Brave ask where to save
  it, according to its own setting?
- **Not counted:** with download checks on, does Brave give the saved
  report's address as this extension's `blob:` URL, so it isn't counted?
- **Markdown:** opened in an editor's Markdown preview, does it show
  headings and lists, and no links?
- **PDF:** opened in Brave's PDF viewer and in macOS Preview, does it show
  the preview's lines, with bold headings and the right page count? Does
  selected text copy out as the same text?
- **320 pixels:** does the text scroll in its own region?

**Measured in Brave, 2026-10-28 and 2026-10-29,** over four passes
(`docs/phases.md` has the full record):
- **Copy:** worked from a click with no prompt. The pasted text was the
  preview's, in every format.
- **Save:** under the page's policy, the link saved
  `websentinel-tab-activity.txt`, `.md` and `.pdf`. Brave saved them to
  Downloads without asking. Two quick presses saved one file. The saved
  `.txt` matched the fixture page's text line for line, compared by
  script, apart from the time and the tab number.
- **Not counted:** after the saves, with download checks on, the Downloads
  section still said no download had been checked. So Brave gives a saved
  report its `blob:chrome-extension://…` address, and the skip works.
- **Markdown:** VS Code's preview showed the headings, the "In short" list,
  the bulleted facts and the italic notes, and no links.
- **PDF:** Brave and Preview showed the designed pages: the band, the "In
  short" box, the tables, and sections whole across the page break. Text
  copied out as the same words.
- **320 pixels:** the page didn't scroll sideways; the text scrolled in its
  own box.
- **Not checked by hand:** that nothing is sent during a copy or a save.
  It's covered by Phase 20's Brave check of the page's `connect-src
  'none'` and by the static test.

---

## 9. Alternatives, not recommended

- **B, export a tab's full scan report** (what `report/report.html`
  shows: the page's host, the findings and their reasons). It's the
  richer report. But reasons quote text the page chose: link text, other
  sites' names and addresses. In a Markdown file that text could become a
  link or an image that loads from a server when the file is previewed.
  In plain text, control characters could reach a terminal. It needs its
  own escaping design, with suspicious addresses broken up
  (`example[.]com`, as threat reports do). That would be a decision of
  its own.
- **C, the lesson's `chrome.downloads.download()` with `saveAs`.** It
  needs the `downloads` permission, which is optional here. A second route
  for when the permission happens to be held would mean two behaviours to
  explain.
- **D, three buttons** ("Download TXT", "Download Markdown", "Copy"), as
  the course's proposal sketched. A format button beside the other
  format's preview would save text the person isn't looking at.
- **E, a rendered Markdown preview.** It needs a parser and an HTML sink
  in a page that forbids one, and would show something other than what's
  saved.
- **F, the Interaction Incident Report.** There are no navigation records
  to build it from.
- **G, a PDF library** (jsPDF, for one). It would be a large third-party
  file inside the extension, to review and keep updated, for a job our
  own small writer can do. The report is ASCII in the standard fonts.
- **H, the browser's print dialog** ("Save as PDF"). It needs no writer,
  but the output is the browser's to decide. It can add the page's address
  and the date in headers and footers, the person must pick the PDF
  destination, and the file name isn't ours. The section would also need
  a print stylesheet that hides everything but the report.

---

## 10. Still out of scope

- Sending, uploading, emailing or printing a report.
- Other formats (HTML, JSON), and a tagged PDF.
- Reports with page addresses (alternative B). Recommended as the next
  decision, 0015, before Chapter 10.18's release review, if the maintainer
  wants it in the release.
- Keeping reports, or making them on a schedule.
- Navigation records and a warning-page log (decision 0013 §10).

---

## Build notes, 2026-10-27

- **Reports sits before Settings** in the navigation, so Settings stays
  last.
- **The limit is 80 facts a section,** not the lesson's 40. The largest
  Findings section the reader can give is 13 names at 5 levels, plus 3
  totals: 68 facts. A test builds it.
- **Findings count every event,** whatever its source. The dashboard's
  summary counted a finding only when its source was "scan" or "inspect",
  so a stored event with any other source counted in neither total. The
  summary now also gives a total of all of them, which the reports use.
- **The PDF's fonts declare WinAnsiEncoding.** The fonts' own encoding
  draws code 39, the text's `'`, as a curly quote (the specification's
  Annex D). The same trap is in the AFM files, which number glyphs in that
  encoding, so the widths are read by glyph name.
- **One save per second,** not "one at a time": a link's click returns at
  once, so there's no request to wait on. A double press saves once.
- **The fixture's "parts of the page" is a count of the page's start
  tags.** The test sandbox's element query sees only links, forms,
  controls and frames. Counting start tags gave 55 for
  `dashboard-page.html`, the number Brave showed for it.
- **The independent PDF check:** macOS's PDFKit opened the tab report,
  the session report and a 150-line file. Page counts, "Page n of m",
  the title and every line matched, parentheses and backslashes included.
  After the 2026-10-28 redesign it opened the tab report, the session
  report and a two-page session report. Every title, heading, label,
  value and note was found in its text, the footers were right, and the
  tab report fits one page.
- **Tests:** 848 pass, and 60 of 60 mutation checks were caught (54 for
  the first build, then the PDF's replaced by 14 for the redesign).
- **The summaries (§4a), 2026-10-29:** 854 tests pass, and 72 of 72
  mutation checks were caught. The expected report texts were written by
  hand, and their 80-column wrapping checked with Python's `textwrap`,
  which shares no code with the product. Both matched on the first run.
  PDFKit found every title, heading, summary, label, value and note in
  three test PDFs. With the summaries, the fixture's tab report runs to two
  pages: Findings and the last section move whole to the second.

---

## Sources

- **The curriculum:** Lessons 10.17.1, 10.17.2 and 10.17.3, each read in
  full on 2026-10-27.
- **MDN:**
  - "Clipboard API", the security considerations;
  - `Clipboard.writeText()`;
  - `<a>`, the `download` attribute;
  - the `blob:` URL scheme;
  - `URL.createObjectURL()`.
- **Chrome for Developers:** the `chrome.downloads` reference.
- **IETF:** RFC 7763, "The text/markdown Media Type".
- **The PDF 1.7 specification** (ISO 32000-1:2008, Adobe's free copy):
  sections 7.3.4.2, 7.5.2, 7.5.4 and 9.6.2.2, and Table 111. Its text was
  extracted with macOS's PDFKit on 2026-10-27.
- **The label check:** a script run 2026-10-27 tested the finding names,
  the dashboard reader's labels and the download sentences against the
  character list.
