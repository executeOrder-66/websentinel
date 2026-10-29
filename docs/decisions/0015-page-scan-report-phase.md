# WebSentinel — Page Scan Report Phase

**Date:** 2026-10-29
**Status:** Accepted 2026-10-29 by the maintainer ("approve"), as drafted:
export from both the Reports section and the full report page.

**Why this is a decision of its own.** The reports of decision 0014 hold
counts and fixed labels only, as the course's reports do: Lesson 10.17.1
§2 ("What a Report May Say") leaves out the page's address because "your
decision is counts and fixed labels only". The maintainer asked for this
richer report, a tab's full scan, after decision 0014 §9 set it aside as
alternative B, and placed it next ("Full scan report comes next",
2026-10-28). No lesson covers it.

It rests on:
- **decision 0014's** report model, formats, preview and export;
- **the full report page** (`report/report.html`), which already shows
  this scan;
- **the sources in §2,** for what page text can do inside a file.

---

## 1. What it is

A third report, the **Page Scan Report**: a tab's newest scan, as the
full report page shows it:
- the site's name;
- the scan's counts;
- every finding with its level, its plain explanation and its reasons;
- how the score adds up.

**It comes in the same three formats,** plain text, Markdown and PDF, and
can be copied or saved, as the other reports can.

**It can be reached from two places:**
- **the dashboard's Reports section,** as a third choice beside the two
  activity reports;
- **the full report page,** which gains the same format choice and Copy and
  Save buttons for the scan it shows (§5).

---

## 2. What's different: text the page chose

**Most of a finding's reasons are our own words.** Some quote what the
page chose, found by reading every rule's reasons on 2026-10-29:

| Rule | Text the page chose |
| --- | --- |
| Link text names a different site | the site name in the link's text, and the site the link goes to |
| Download with a misleading file name | the file name, from the link's `download` attribute or the last part of its address |
| Unusual link address | a numeric address, a port, the address's protocol |
| Link lets the new tab redirect this page | the site the link opens |
| Form sends information unencrypted | the site the form sends to |
| Password or payment form sends to another site | the site the form sends to, and this site's name |

Site names come from the browser's address parser, which writes them in
plain ASCII. A name in another script becomes "xn--…". The claimed name in
link text matches a pattern of letters, digits, dots and hyphens. **A file
name can be anything,** and no reason holds a page's `javascript:` code,
only its protocol.

**What that text could do in a saved file:**
- **in Markdown,** a link, or an image that loads from a server when the
  file is previewed, so opening the report would tell that server. Raw
  HTML can do the same. GitHub-flavoured Markdown also links bare text:
  "`www.` … followed by a valid domain", "`http://`, or `https://`" and
  email addresses (the GFM spec, "Autolinks (extension)");
- **in plain text and PDF,** many readers and chat apps turn site names
  into links, so one click opens the site the report warns about;
- **in any format,** hidden characters:
  - the right-to-left override (U+202E), which "causes the text that
    follows it to be displayed in reverse", so "invoice[U+202E]fdp.exe"
    shows as "invoiceexe.pdf" (MITRE ATT&CK T1036.002, "Right-to-Left
    Override");
  - zero-width characters and lookalike letters;
  - control codes that a terminal acts on;
- **size:** a finding keeps every different reason, so a page with 500
  such links has 500 reasons.

---

## 3. The design: page text is its own kind of text

**The report model gains a second kind of text, page text.** Our own words
keep decision 0014's character list. Page text is built by one function,
`preparePageText()`, in four steps:
1. **Whitespace runs** become one space.
2. **Every character outside printable ASCII** is written as its code,
   such as `[U+202E]` or `[U+0430]`. So a hidden direction mark or a
   lookalike letter shows instead of acting.
3. **Defanged,** as threat reports write suspicious addresses: a `.`
   between a letter or digit and a letter becomes `[.]`, `http` at the
   start of an address becomes `hxxp`, and `@` becomes `[@]`. So
   `example.org` becomes `example[.]org`, which no reader or chat app turns
   into a link. A domain needs a period, which the GFM spec requires too.
4. **Cut** to 300 characters, ending in "...".

**The model accepts page text as printable ASCII only,** at most 300
characters. Each format then sets it apart:
- **plain text and PDF:** printed as it is, which is ASCII and defanged;
- **Markdown:** every ASCII punctuation character is escaped with a
  backslash. CommonMark: "Any ASCII punctuation character may be
  backslash-escaped". So no page text can open a link, an image, HTML,
  emphasis, a heading or a list.

**Reasons are capped:** at most 10 for each finding, then "and 490 more
reasons, in the full report page".

**The report says how it writes page text,** in its limits section:
- "Text from the page is shown as WebSentinel found it, with two changes.
  Site names are written with [.], so they can't be opened by accident.
  Characters outside plain ASCII are written as their code, such as
  [U+202E], so hidden and lookalike characters show."

---

## 4. What the report holds

| Section | Holds |
| --- | --- |
| In short | "The newest scan of this tab found 2 kinds of pattern worth a closer look. The highest level was High.", "Its risk score was 65 out of 100." and "These are things worth a closer look, not proof of harm." No page text |
| Page | The site's name (page text, defanged), whether the address is https, and the counts: parts of the page, links, buttons, forms, embedded frames |
| One section per finding | Its name as the heading, its level and how many parts of the page, its plain explanation, and its reasons (page text, at most 10) |
| How the score adds up | One line per finding with its points, the total, and the cap at 100, as the full report page says it |
| What this report can't say | The scan is the newest one for the tab, and only that. Findings are patterns, not proof. How page text is written (§3) |

**Left out:**
- **the time of the scan.** The report keeps only "Data read", as the
  others do;
- **any full address.** The scanner already strips credentials, the query
  and the fragment from addresses (`url-utils.js`), and no reason holds a
  whole address, only a site name or a file name.

**The file names** are `websentinel-page-scan.txt`, `.md` and `.pdf`. A
file name never includes the site.

---

## 5. Where it lives

**In the Reports section:**
- a third choice, "Page Scan Report";
- a tab picker listing the tabs that have a stored scan;
- the same Copy, Save, sentences and notice as the other reports.

**On the full report page:**
- the same format choice, Copy and Save, for the scan it shows;
- the controls move into a module both pages share;
- **the page gains the dashboard's `<meta>` Content Security Policy,**
  with `connect-src 'none'`, which it doesn't have now.

**The dashboard reads the stored scans** through a new reader, with shape
gates, the same way it reads the activity record. The full report page
keeps its own reader.

**Download checks** already skip any blob from this extension's pages,
the report page's included.

---

## 6. Hard boundaries, data and permissions

1. **Secrets:**
   - no reason holds a typed value: the form rules name kinds of field,
     never their contents;
   - this was checked across every rule (§2).
2. **Local only:**
   - as decision 0014;
   - the report page's new policy also blocks its network requests.
3. **Minimum data and permissions:**
   - **this report holds browsing data:** the site you scanned, the sites
     its links and forms go to, and file names it links to;
   - **that's why it's made only when you ask,** for one scan, and stored
     nowhere;
   - it has no scan time and no full addresses;
   - no permission is added.
4. **Claims:**
   - reasons and explanations are the existing, calibrated wording;
   - "In short" ends with the popup's "not proof of harm".

---

## 7. Testing

**Unit tests (Node):**
- **page text:**
  - each control, bidi, zero-width and lookalike character, and an emoji,
    written as its code;
  - `www.`, `http://`, `https://`, an email address, a numeric address and
    a port, defanged;
  - the cut at 300, and whitespace runs;
  - the output always printable ASCII;
- **Markdown:** every ASCII punctuation character in page text escaped,
  checked character by character;
- **a hostile scan,** with reasons holding `[x](https://e.example)`, an
  image `![i](http://localhost:8000/beacon.png)`, `<img src=x
  onerror=…>`, `www.evil.example`, an email address, `invoice[U+202E]fdp.exe`,
  an ANSI escape, a 5,000-character file name and 500 reasons. The expected
  text in each format is written by hand;
- **the PDF:** no annotations or links, and page text inside the margins;
- **the report page:** its policy, the shared controls, and that it reads
  no other tab's scan.

**Mutation checks** on each guard, as for every phase.

**The fixture:** `tests/fixtures/scan-report-page.html`, a page whose links
carry the hostile names above, including an image address on the fixture
server.

---

## 8. Open questions, settled by measurement in Brave

- **The beacon:** opening the saved `.md` in VS Code's preview should send
  no request for `/beacon.png`. The server's log shows whether it did.
- **Links:** do Brave's PDF viewer, Preview, TextEdit and VS Code show any
  site name as a link?
- **Hidden characters:** does the right-to-left file name show as
  `[U+202E]` in every format?
- **The report page:** do its Copy and Save behave as the dashboard's,
  under its new policy?

---

## 9. Alternatives, not recommended

- **B, rules that keep page text apart,** each reason as a template plus
  values, so only the values are treated as page text. It's the cleaner
  separation, but it changes all eleven rules and every place that shows a
  reason. Treating a whole reason as page text costs only some escaping of
  our own words.
- **C, escaping without defanging.** Site names would stay clickable in
  plain text, PDF and chat apps.
- **D, characters as they are.** A right-to-left override would reverse
  the file name in the report, as it does on the page.
- **E, export only from the Reports section.** It means less code, but
  you'd have to leave the report you're reading to save it.
- **F, no Markdown for this report.** That would drop a format the other
  reports have, when escaping makes it safe.

---

## 10. Still out of scope

- Sending, uploading, emailing or printing a report.
- Older scans: only each tab's newest is kept (decision 0013).
- Full addresses, paths or queries in a report.
- HTML and JSON formats.

---

## Sources

- **The curriculum:** Lesson 10.17.1 §2 ("What a Report May Say").
- **CommonMark Spec 0.31.2,** §2.4 "Backslash escapes": "Any ASCII
  punctuation character may be backslash-escaped". The definition of ASCII
  punctuation is in §2.1.
- **GitHub Flavored Markdown Spec,** "Autolinks (extension)": the `www.`,
  `http://`/`https://` and email autolinks.
- **MITRE ATT&CK T1036.002,** "Right-to-Left Override".
- **This repository,** read 2026-10-29:
  - every rule's reasons (`extension/detection/`, `scanner/url-heuristics.js`);
  - `storage/scan-store.js`;
  - `report/report.js`;
  - `detection/aggregate-findings.js`, which keeps every distinct reason.
