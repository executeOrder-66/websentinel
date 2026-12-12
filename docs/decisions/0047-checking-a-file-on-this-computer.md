# WebSentinel — Checking a File on This Computer (the file check)

**Date:** 2026-12-02
**Status:** Accepted 2026-12-02 by the maintainer ("approve decision 0047,
go with A for all five"): A for each of §6's five choices. Built
2026-12-03, measured in headed Brave the same day (Build notes, below).
Brave-checked by the maintainer, reported 2026-12-07: as predicted, with
one gap found: an ordinary video isn't recognised (flag F36, Brave check,
below). Amended by §4.3a the same day, at the maintainer's request ("go with
A, fix F36 now"); measured in headed Brave, and rechecked by the maintainer
2026-12-08.

**What's open.** The maintainer asked for a stronger download check (2026-12-02):
- scanning downloaded files for malware, perhaps through VirusTotal;
- unpacking archives "in a separate, safe environment" to look for
  malicious code;
- size limits;
- or a separate desktop app.

They said these would mean giving up WebSentinel's privacy boundaries, and
that they were willing to do so, because a check of file names alone
wasn't enough for users to find value.

After comparing the options in conversation, the maintainer chose to keep
the hard boundaries and build only the parts that work on this computer:
"I'll go with your recommendation and only build the features you say are
worth building."

**Why it needs a decision:**
- a new extension page;
- four new findings;
- WebSentinel reading a file's bytes for the first time;
- and a record of what was left out and why (§2), so it isn't proposed
  again without new evidence.

No lesson covers it. Lesson 10.13.1 §13 ("WebSentinel Connection") keeps
Chapter 10.13 to awareness, and decision 0012 §1 says the download check
"doesn't check what the file does". This still doesn't: it reads what the
file *is*, never what it does.

---

## 1. What WebSentinel knows about a downloaded file now

- **Its name and its address, reduced to extensions** (decision 0012):
  "Downloaded file doesn't match its name or address", when a program
  arrives where a document, image, audio/video file or archive was
  suggested.
- **Nothing of its contents, and an extension can't get them.** Chrome's
  `chrome.downloads` reference (read 2026-12-02) lists 21 `DownloadItem`
  properties. They give the path, sizes, type, addresses and state. None
  gives a hash or the file's bytes. No method reads a file:
  - `open()` "Opens the downloaded file now" in another app;
  - `show()` shows it "in its folder in a file manager".
- **Chrome's `danger` label isn't a verdict.** It was `"safe"` for a
  program served from a `.mp4` address (Lesson 10.13.1 §6, decision 0012
  §2), and decision 0012 keeps none.

**So a file's contents can reach WebSentinel one way only: the person
gives it the file,** by choosing it or dropping it on a WebSentinel page.
A page can read a file chosen with `<input type="file">` "using
JavaScript code and the File API" (MDN, `<input type="file">`), and a
dropped one from the `drop` event (MDN, "File drag and drop").

---

## 2. What was considered and left out, and why

| Option | Left out because |
| --- | --- |
| **Giving up the hard boundaries** for stronger checks | WebSentinel can see every site (`host_permissions: ["<all_urls>"]`, decision 0006). Its privacy is why someone would trust it with that. And what giving them up would buy is small (the rows below). The project's founding brief already ruled the idea out: a "File scanner using VirusTotal" "would not provide a strong USP", and WebSentinel "should **not attempt to replace antivirus software or browser Safe Browsing**" (Project Context §3, §4). |
| **Uploading files to VirusTotal** | "The contents of submitted files or pages may also be shared with premium VirusTotal customers" (VirusTotal, "How it works"). Its "Public vs Premium API" page lists, among premium features, the ability to "download submitted samples for further research". A private document sent there could be downloaded by strangers. |
| **Looking up every download's hash on VirusTotal automatically** | It would send VirusTotal a record of everything the person downloads (hard boundary 2). The free API "is limited to 500 requests per day and a rate of 4 requests per minute" and "**must not** be used in commercial products or services". Each person would need their own account and key, and "You are not allowed to register multiple accounts" to get around the limits (all from "Public vs Premium API"). A scanner that doesn't know a file yet, as with a new one, finds nothing, and "nothing found" reads as "safe" (hard boundary 4). |
| **Unpacking archives "safely" to find malicious code** | Unpacking runs nothing; opening the file does. The hard part is judging the contents once they're visible. That needs a malware database kept up to date, or running the file in a sealed machine, and an extension has neither. Unpacking also brings archives built to expand to enormous sizes. §4 lists an archive's contents **without unpacking it**. |
| **Downloading a file a second time to read it** | A second request to the site: it may send a different file, and one-time links fail. |
| **A separate desktop app** | It could read files and run a real scanner. But it would be another product: malware databases kept up to date, code signing on each system, installers, updates. And systems have their own scanners: the Project Context (§3) names Windows Defender. It's also outside decision 0002's envelope (a Chrome extension only). |

**What the browser already does,** so WebSentinel needn't repeat it:
- "Each time you visit a website or attempt a download, Chrome checks
  with Safe Browsing" (Chrome Help, "Choose your Safe Browsing protection
  level");
- Enhanced protection adds "in-depth scans of suspicious downloads".
- Chrome Help ("Google Chrome blocks some downloads") calls a file
  "Suspicious" if it may hide malware "inside archive files like .zip or
  .rar", and adds: "A password may also be added to avoid detection."
- Whether Brave does the same wasn't checked.

---

## 3. What was read, 2026-12-02

- **MDN, `SubtleCrypto.digest()`:** SHA-256 is supported, and "this API
  does not support streaming input: you must read the entire input into
  memory before passing it into the digest function." Secure contexts
  only. That an extension page counts as one is confirmed in the build.
- **MDN, `Blob.slice()`:** returns "a new `Blob` object which contains
  data from a subset of the blob", and a negative start counts from the
  end. `Blob.arrayBuffer()` resolves with the bytes. So a part of a large
  file can be read without the rest.
- **MDN, "File drag and drop":** "the element must also cancel the
  `dragover` event" for `drop` to fire. The page should also cancel `drop`
  on `window`, so the browser doesn't open a file dropped beside the target.
- **MDN, `rel="noreferrer"`:** the browser omits "the `Referer` header"
  and behaves "as if the `noopener` keyword were also specified."
- **MDN, `DecompressionStream`:** takes `"deflate-raw"`, "DEFLATE ...
  without a header and trailing checksum", which is how a ZIP entry is
  stored. Whether Brave supports that format is measured in the build.
- **PKWARE's ZIP specification, APPNOTE.TXT 6.3.10** (read in parts; §5
  to §7.3.4 only as a summary, not relied on):
  - the end of central directory record, signature `0x06054b50`, ends with
    a 2-byte comment length and the comment;
  - each central directory entry, signature `0x02014b50`, holds the flag,
    method, sizes, name length and offset;
  - flag bit 0: "the file is encrypted";
  - bit 13: set when "encrypting the Central Directory", which masks the
    real names;
  - with central directory encryption, the record's entry count is
    `0xFFFFFFFF` (§7.3.6);
  - ZIP64's locator `0x07064b50` and record `0x06064b50`;
  - method 99: "AE-x encryption marker";
  - the local header `0x04034b50`.
- **WHATWG MIME Sniffing** (19 October 2026), byte patterns:
  - PDF `25 50 44 46 2D` ("%PDF-") and PostScript;
  - ZIP `50 4B 03 04`, RAR 4.x `52 61 72 21 1A 07 00`, GZIP `1F 8B 08`;
  - PNG, JPEG, GIF, WebP, BMP, ICO;
  - Ogg, WAVE, AVI, AIFF, MIDI, MP3 with ID3;
  - its MP4 (`ftyp`) and WebM steps.
- **Programs:**
  - **Windows:** Microsoft's "PE Format": "At location 0x3c, the stub
    has the file offset to the PE signature", which is "PE\0\0". The page
    doesn't mention "MZ". Microsoft Learn's archived MSDN Magazine article
    (Pietrek, February 2002) does: "e_magic ... needs to be set to the
    value 0x5A4D", "MZ".
  - **Linux:** elf(5): `7F 45 4C 46`.
  - **macOS:** xnu's `loader.h`: `0xfeedface`, `0xfeedfacf` and their
    swapped forms. Its `fat.h`: `0xcafebabe` for files holding several.
- **Windows shortcuts,** [MS-SHLLINK]: "HeaderSize ... MUST be
  0x0000004C", and "LinkCLSID ... MUST be
  00021401-0000-0000-C000-000000000046".
- **Office macros:**
  - [MS-OFFMACRO2] (2024-08-20), §2.1.1.2, §2.2.1.3, §2.3.1.2: the VBA
    Project part's content type is `application/vnd.ms-office.vbaProject`.
    A package "MUST contain at most one VBA Project part". No part name is
    fixed.
  - Microsoft's Open Packaging Conventions overview: a package's content
    types are in "a package-specific stream, called the Content Types
    stream".
  - Microsoft Learn, "Macros from the internet are blocked by default in
    Office": Office blocks them. "This change only affects Office on
    devices running Windows", and "doesn't affect Office on a Mac".

**Not confirmed, read during the build or left out:**
- the Content Types stream's name in the ZIP, `[Content_Types].xml`
  (ECMA-376 Part 2, not read);
- whether `0xcafebabe` is also a Java class file's start (not read; both
  would be programs);
- [MS-CFB], for old Office files (the page returned 404; not used);
- VirusTotal's address for a file's page: none in the documentation I
  could read, so §4.6 links to its home page;
- VirusTotal's terms and privacy policy: their pages loaded with no text.
  **The maintainer should read them before approving §4.6.**

---

## 4. The change

### 4.1 The page

**A new extension page, `file-check/file-check.html`, "Check a file".**
- **One file at a time.** The person chooses it with a button, or drops
  it on the page.
- **What it says first:** "Choose a file, or drop it here. WebSentinel
  reads it on this computer and sends it nowhere. It doesn't open or run
  the file."
- **Where it opens from:** a "Check a file" button in the popup's
  Downloads section, and one in the dashboard's Downloads section. The
  buttons are there whether download checks are on or off, since the file
  check needs no permission.
  - The page opens with `chrome.tabs.create`, which needs no permission
    (`dashboard/open-dashboard.js`).
- **A page in a tab, not the popup:** a file chooser takes focus, and a
  popup closes when it loses focus. Decision 0012 §4 put the permission
  prompt on the settings page for the same reason.
- **The dashboard's policy,** checked by `tests/page-policy.test.js`
  (seven pages). Reading a chosen file isn't a network request.
- **The worker isn't involved.** The page runs the reader and the rules
  itself, as ES modules.

**The same pipeline, by module:**
- `file-check/file-reader.js` observes;
- the new rules in `detection/` turn that into findings;
- `file-check/file-check.js` presents.

The presenting file reads no bytes.

### 4.2 What the reader reads (observation)

Facts only, no judgments:
- **The name and size** the browser gives for the file.
- **How it starts:** its first 4,096 bytes. For a Windows program, it also
  reads the 4 bytes at the offset found at `0x3C`, when that offset is
  inside the file. Then it matches the table in §4.3 and returns one kind
  or `null`.
- **For a ZIP** (`50 4B 03 04`), **its list of files, without unpacking**:
  - It reads the last 65,557 bytes (22 plus a comment of up to 65,535,
    from the 2-byte length field) to find the end record. It follows
    ZIP64's locator when there is one.
  - From the central directory it takes each entry's name, whether bit 0
    (encrypted) is set, and whether the name ends in "/" (a folder).
  - Every offset and length is checked against the file's size. A file
    that fails a check gives "couldn't read its list of files", never a
    crash.
  - Names hidden by central directory encryption (bit 13, or an entry
    count of `0xFFFFFFFF` with no ZIP64 locator) give `namesHidden`.
- **For an Office package:**
  - **What it reads:** one entry, the Content Types stream, when the
    ZIP lists it. Its compressed size must be up to 256 KB, and only its
    first 1 MB is decompressed (`DecompressionStream("deflate-raw")`, or
    as stored).
  - **What it looks for:** whether the stream names
    `application/vnd.ms-office.vbaProject` ([MS-OFFMACRO2]).
  - **Why this entry:** no part name is fixed, so a file name alone
    can't settle it.
  - **Nothing else in any file is decompressed.**
- **Its fingerprint,** SHA-256, for a file up to the limit in §4.5. That's
  the only read of a whole file (MDN: `digest()` takes the whole input).

The reader keeps the kind it matched, never the bytes. An archive inside
an archive is counted, never opened.

### 4.3 The signature table

From the sources in §3. Each kind maps to a category in
`detection/file-types.js`.

| Kind | Bytes | Category |
| --- | --- | --- |
| Windows program | `4D 5A` ("MZ") at 0, and `50 45 00 00` ("PE\0\0") at the offset in `0x3C` | program |
| Linux program | `7F 45 4C 46` | program |
| macOS program | `FE ED FA CE`, `FE ED FA CF`, `CE FA ED FE`, `CF FA ED FE`; `CA FE BA BE` or `BE BA FE CA` (several in one) | program |
| Windows shortcut | header size `4C 00 00 00`, then the LinkCLSID's 16 bytes | shortcut |
| PDF, PostScript | MIME Sniffing's rows | document |
| PNG, JPEG, GIF, WebP, BMP, ICO | MIME Sniffing's rows | image |
| Ogg, WAVE, AVI, AIFF, MIDI, MP3 with ID3, MP4, WebM | MIME Sniffing's rows and steps | media |
| ZIP, RAR 4.x, GZIP | MIME Sniffing's archive rows | archive |

A Windows program needs both markers, so a text file that happens to start
with "MZ" isn't one. Anything else is "not recognised", which is a fact and
not a finding. A ZIP named `.docx`, `.xlsx` or `.pptx` is ordinary, since
those are ZIP packages.

### 4.3a Videos in the MP4 family (amended 2026-12-07, flag F36)

**What the Brave check found.** A 276 MB `.mp4` of the maintainer's showed
"WebSentinel doesn't recognise how it starts." Its first box named the
brands `isom` and `iso2`. The MIME Sniffing rule above recognises MP4 only
when a brand begins "mp4", so it didn't.

**The change.** After that rule, a file whose first box is an `ftyp` box,
laid out as MIME Sniffing reads one, is recognised by the brands it names.
The brands come from the MP4 Registration Authority's list
(mp4ra.org/registered-types/brands, 291 entries, read 2026-12-07). Each
entry names the specification that registers it:
- **an image** ("It starts the way a HEIF or AVIF image does.") when a
  brand is registered by HEIF (ISO/IEC 23008-12), AVIF, MIAF (ISO/IEC
  23000-22) or JPEG 2000 in HEIF. These are checked first, since a photo's
  box often names a base-format brand too;
- **a video or audio file** ("It starts the way a video or audio file in
  the MP4 family does.") when a brand is registered by the ISO base media
  format (ISO/IEC 14496-12: `isom` is "All files based on the ISO Base
  Media File Format"), MP4 (ISO/IEC 14496-14), QuickTime, iTunes, 3GPP,
  3GPP2, DASH or CMAF;
- **not recognised**, as before, when it names only other brands: a
  camera maker's own, omnidirectional media or broadcast formats.

**The order changes too.** The `ftyp` checks now come before the table's
other starts. A box of 256 bytes starts `00 00 01 00`, as a Windows icon
does, and would have been named an icon. A box needs "ftyp" at byte 4 and
a size inside the bytes read, which none of the other starts can give.

**What doesn't change.** No rule reads a media or image kind (a promise
comes from the name), so no finding changes. Only the page's "It starts
the way ... does." line does.

### 4.4 The findings

Detection rules, as pure functions with the usual Finding shape. Their
reasons are written under decision 0008. Names from the file are page
text: prepared as `models/page-text.js` prepares them (codes for
characters outside printable ASCII, addresses defanged, cut at 300). So
a name with a right-to-left override shows `[U+202E]` and can't act.

**1. "File doesn't match its name"** (`file-name-mismatch`, Medium, 6b),
when either holds:
- the name's last extension is a document, image, audio/video file or
  archive, and the file starts like a program or shortcut;
- the name has decision 0012's double extension (`invoice.pdf.exe`).

Reasons:
- "Its name ends in ".pdf", which is a document, but it starts the way a
  Windows program does."
- "Its name ends in ".exe", which is a program or installer, though the
  ".pdf" before it makes it look like a document."
- Always, last: "WebSentinel read the file's first bytes. It didn't run
  the file or check what it does."
- Context line, decision 0008 §7's for the download finding: "A program
  named to look like a document is a common way to get one opened by
  mistake."

**2. "Archive holds a file with a misleading name"**
(`archive-name-mismatch`, Medium): an entry named with that double
extension.
- One reason per entry, up to 10, then "and 4 more like these": "It holds
  "invoice.pdf.exe": ".exe" is a program or installer, though the ".pdf"
  before it makes it look like a document."
- Last: "WebSentinel read the archive's list of files. It didn't unpack or
  run any of them."

**3. "Archive is protected with a password"** (`archive-password`, Low):
- Reasons: "4 of its 6 files are protected with a password." Or, when the
  names are hidden: "It hides the names of the files inside it."
- Then: "Security scanners can't look inside them without the password.
  WebSentinel never asks for it."
- Context: "Chrome's help names a password on an archive as a way a file
  can avoid detection."
- Neither uses a word on Lesson 10.13.2 §6's banned list, which includes
  "malware".

**4. "Office file contains macros"** (`office-macros`, Low, 6d):
- Reason: "It holds a macro project
  (application/vnd.ms-office.vbaProject): code that can run inside the
  document."
- Then: "WebSentinel didn't read or run the macros."
- Context: "On Windows, Office blocks macros in files from the internet
  unless you unblock the file. Office on a Mac doesn't."

**Not findings, shown as facts:**
- what the file starts like ("It starts the way a PDF document does.", or
  "WebSentinel doesn't recognise how it starts.");
- for an archive, how many files and folders, by category: "12 files and
  2 folders: 3 programs or installers, 1 shortcut, 8 others." Archives
  inside it are counted as "not opened" (6c).

**No risk score.** A score adds up a page's findings, and these belong to
no page. Each finding shows its severity badge.

**The empty result:** "WebSentinel found nothing to report about this
file. That doesn't mean it's safe." (decision 0008 rule 2).

### 4.5 Limits

| What | Read | Above it |
| --- | --- | --- |
| How it starts | first 4,096 bytes, plus 4 at the PE offset | any size |
| An archive's end record | last 65,557 bytes | any size |
| An archive's list of files | up to 16 MB of central directory and 100,000 entries | "WebSentinel read the first 100,000 files in its list." The findings cover those |
| The Content Types stream | 256 KB compressed, 1 MB decompressed | the macro check says it couldn't read it |
| The fingerprint | files up to 256 MB | "This file is over 256 MB, so WebSentinel didn't work out its fingerprint." |

The numbers are a starting point, measured in headed Brave before they're
fixed: time and memory at 64 MB, 256 MB and 1 GB.
- **No streaming SHA-256 of our own:** more code to get right, when the
  browser has one.
- **No archive bombs:** nothing is unpacked but one capped stream.

### 4.6 The fingerprint and VirusTotal (6a)

The page shows the file's SHA-256 with a **Copy** button (`writeText`, as
the dashboard's reports copy, decision 0014), and says:

> This is the file's fingerprint (SHA-256). You can search for it on
> VirusTotal to see whether anyone has reported this exact file.
> Searching sends VirusTotal the fingerprint, not the file. If it has no
> report, think before uploading a private file: VirusTotal may share
> what's uploaded with its paying customers.

A link, "Open VirusTotal", goes to `https://www.virustotal.com/`:
- in a new tab, with `rel="noreferrer"`;
- **carrying nothing.** The person pastes the fingerprint there
  themselves.

WebSentinel sends nothing, and makes no request to VirusTotal.

### 4.7 What's kept

Nothing:
- no storage, no activity event, no report, no message to the worker;
- the file and what was read of it stay in the page's memory until
  another file is chosen or the page closes.

---

## 5. Hard boundaries

1. **Secrets:** WebSentinel never asks for an archive's password. It reads
   only what §4.2 lists from a file the person chose, and keeps none of it.
2. **Local-first:** nothing is sent. The VirusTotal link carries nothing,
   and it's the person who searches (6a).
3. **Permissions:** none added; `manifest.json` doesn't change, so the
   ledger doesn't either.
4. **Claims:** each reason says what the bytes or names showed, and the
   last reason says what wasn't checked. The empty result keeps "That
   doesn't mean it's safe."

---

## 6. The maintainer's choices

- **6a, the fingerprint:**
  - **A (recommended): fingerprint, Copy, and a link to VirusTotal's home
    page** (§4.6). The person decides whether to search, and the link
    carries nothing.
  - **B: fingerprint and Copy, no link.**
  - **C: no fingerprint.**
- **6b, the level of "File doesn't match its name":**
  - **A (recommended): Medium,** as decision 0012's download finding. The
    bytes are stronger evidence than an address, but nothing observes what
    the file does.
  - **B: High** when the bytes show a program, since a program named
    `.pdf` has hardly an ordinary reason.
- **6c, shortcuts and scripts inside an archive:**
  - **A (recommended): counted, not a finding.** This narrows what I said
    in conversation ("could also flag shortcut and script files inside an
    archive"). Decision 0012 §1's principle: a risky file alone isn't a
    finding. Software archives hold programs and scripts, and nothing I
    read says how often an ordinary archive holds a shortcut.
  - **B: a Low finding for a shortcut** (`.lnk`) in an archive.
- **6d, the macro check:**
  - **A (recommended): read the Content Types stream** (§4.2). It's the
    one decompressed entry, capped, and it rests on [MS-OFFMACRO2]'s
    content type.
  - **B: by an entry's name, `vbaProject.bin`,** with nothing
    decompressed. That name is a convention, not in [MS-OFFMACRO2], and a
    renamed part is missed.
  - **C: left out.**
- **6e, direction characters in a name** (not in the list approved in
  conversation):
  - **A (recommended): left for a later decision.** Names already show
    `[U+202E]` as a code (§4.4).
  - **B: a finding now.** MITRE ATT&CK T1036.002: the right-to-left
    override (U+202E) can "disguise a string and/or file name to make it
    appear benign". A program named `invoice[U+202E]fdp.exe`, which looks
    like `invoiceexe.pdf`, gets no finding from §4.4, since its last
    extension and its bytes agree.

---

## 7. Testing

- **Node:**
  - **the reader on bytes built in the test** (a ZIP writer in
    `tests/helpers/`):
    - each signature row, with near-misses: "MZ" with no "PE\0\0", an
      offset past the end, "%PDF" with no dash;
    - ZIPs with a comment of 0 and 65,535 bytes, ZIP64, bit 0, bit 13 and
      method 99;
    - a truncated directory, offsets and lengths past the end;
    - 100,001 entries, and folders;
    - a Content Types stream stored, deflated, over 256 KB, and
      decompressing past 1 MB;
  - **the four rules** at each edge, and the banned-word check over every
    reason (Lesson 10.13.2 §6's list, as in
    `tests/download-type-mismatch-rule.test.js`);
  - **the page** in the `node:vm` sandbox: a chosen and a dropped file,
    each state's text, Copy, and the link's `href` and `rel`;
  - **`tests/page-policy.test.js`** expects seven pages.
- **A check page, `tests/fixtures/file-check-page.html`,** with its
  sample files listed:
  - **what's served:** a "PDF" that starts with a Windows program's two
    markers and holds no code, a plain PDF, an archive holding
    `invoice.pdf.exe` (empty), a password-flagged archive, a package
    declaring a macro project, and a plain archive;
  - **how:** a fixed table in `tests/serve.js` builds each file when
    asked, as the `/lab/` names are served (decision 0018), so no
    program-like file is in the repository;
  - **Keep:** the page says to press Keep if Brave holds one.
- **Predictions hashed first,** a control on `main`'s files, and mutation
  checks.
- **Measured in headed Brave:**
  - the file chooser and dropping;
  - the policy doesn't block reading the file;
  - `"deflate-raw"` is supported;
  - §4.5's times and memory;
  - the link opens a tab with no referrer.
- **Brave check:** the check page's six files and a real download.

---

## 8. Not in it

- **Sending anything:** uploading a file, looking up a fingerprint, any
  request.
- **Checking downloads by themselves:** an extension can't read them
  (§1).
- **Unpacking:** opening an archive inside an archive, or reading what's
  inside RAR, 7z, tar or GZIP files (recognised by how they start, their
  contents not listed).
- **Old Office files'** (`.doc`, `.xls`) macros, which need the compound
  file format.
- **Scripts recognised by their contents,** and disk images' contents.
- **Running or opening anything.**
- **Storing results,** or adding them to reports or the activity record.
- **The desktop app** (§2).

---

## Build notes, 2026-12-03

**What was built**, on branch `phase-54-file-check`:
- **The page,** `extension/file-check/`:
  - `file-check.html` and `file-check.css`;
  - `file-check.js`, which presents;
  - `file-reader.js`, `file-signatures.js` and `zip-directory.js`, which
    observe;
  - `open-file-check.js`, which the popup and the dashboard call.
- **The rules,** in `detection/`:
  - `file-name-mismatch-rule.js`, `archive-name-mismatch-rule.js`,
    `archive-password-rule.js` and `office-macros-rule.js`;
  - `file-findings.js`, which runs them in order;
  - `file-kinds.js`, the kinds' categories and words.
- **"Check a file"** in the popup's Downloads section
  (`popup/downloads-line.js`) and the dashboard's
  (`dashboard/dashboard-sections.js`).
- **Tests:**
  - `tests/file-signatures.test.js`, `tests/zip-directory.test.js`,
    `tests/file-reader.test.js`, `tests/file-rules.test.js` and
    `tests/file-check.test.js`;
  - the check page, `tests/fixtures/file-check-page.html` with
    `file-check-cases.js`, and its `tests/file-check-page.test.js`;
  - `tests/helpers/zip-bytes.js`, which writes ZIPs byte by byte;
  - additions to the popup, dashboard, page-policy and wording tests.

  1,947 tests pass.
- **No permission,** and no manifest change.

**Where the build differs from §4 and §7:**
- **The file check's names have their own table.**
  `FILE_FINDING_TYPE_LABELS` and `FILE_FINDING_CONTEXT` in
  `popup/presentation.js`, read by `describeFindingType()` and
  `describeFindingContext()`.
  - **Why:** in `FINDING_TYPE_LABELS` they raised the largest Session
    Activity findings section past the reports' 100 facts (decision 0038),
    and the reports never hold them (§4.7).
  - The wording test holds the new table to the same rules.
- **Entry names aren't defanged on the page.** §4.4 said names are
  "prepared as `models/page-text.js` prepares them". That preparation is
  for saved reports. WebSentinel's own pages code characters instead
  (decision 0019), and defanging would show `invoice[.]pdf[.]exe`. So the
  page codes every character outside printable ASCII
  (`showReason()`), and the rule cuts a name over 300 characters in the
  middle, as page text is cut (decision 0041).
- **The check page builds its six files in the browser,** as `blob:`
  downloads, from `file-check-cases.js`, which the Node test reads too. §7
  said a table in `tests/serve.js` would serve them. No route was added,
  and the repository holds none of the files.
- **The Content Types stream's name** is from Microsoft Learn ("About the
  Open XML SDK"): "The package contains a [Content_Types].xml part". That
  page doesn't say where the part lies, so only the entry with exactly that
  name at the top is read. Its Default and Override elements weren't read
  about: the check looks for the content type anywhere in the stream's text
  (case-insensitive, as MIME types are).
- **A shortcut's 16 CLSID bytes** follow [MS-DTYP] §2.3.4.2: "Data1 ...
  in little-endian byte order", and the same for Data2 to Data4.
- **The WebM check is simpler than MIME Sniffing §6.2.2,** whose steps
  were read only in outline. It's the EBML header, then the DocType id and
  "webm" within the first 38 bytes. Only the page's "starts the way" line
  uses it; no rule does.
- **Names:** UTF-8 when flag bit 11 is set or when the bytes are valid
  UTF-8. Otherwise the spec's IBM code page 437, which `TextDecoder`
  doesn't offer, so a byte outside ASCII shows as U+FFFD (written as its
  code).
- **`withoutCopyNumber()`** moved from `downloads/download-watch.js` to
  `detection/file-types.js`, so both checks read Chrome's " (1)" copies
  alike.
- **The macro context line** gained "can", as the wording test requires
  of every context line: "Macros are code that can run when you open the
  document and allow them."

**Measured in headed Brave 1.98.62 (Chromium 156.0.8078.74), 2026-12-03:**
- **The setup:** a second Brave with a throwaway profile and WebSentinel
  loaded unpacked, driven over the DevTools protocol. The six samples were
  written by the fixture's own cases file. Predictions were written and
  hashed first (SHA-256 beginning `609fa4c9ff317fda`), and **all held**.
- **The page:**
  - `isSecureContext`, `crypto.subtle` and
    `new DecompressionStream("deflate-raw")` are all available on the
    extension page;
  - the six samples showed exactly the check page's lines;
  - a drop of one file was checked, a drop of two gave "Drop one file at a
    time.", and the tab stayed on the file check;
  - the only requests were the page's own modules, and the console had no
    error or warning (so the policy blocked nothing);
  - the popup's and the dashboard's "Check a file" each opened the page.
- **Sizes** (time from choosing the file to "Checked"; memory as the most
  any of that Brave's processes grew):

  | File | Whole check | Memory | Fingerprint alone (read + digest) | Memory |
  | --- | --- | --- | --- | --- |
  | 64 MB | 148 ms | +58 MB | 37 + 60 ms | +7 MB |
  | 256 MB | 515 ms | +477 MB | 222 + 420 ms | +402 MB |
  | 512 MB | 5 ms (no fingerprint) | 0 | 749 + 850 ms | +1,021 MB |
  | 1 GB | 4 ms (no fingerprint) | +1 MB | 1,628 + 3,577 ms | +1,432 MB |

  **The 256 MB limit is kept.** Memory grows by about twice the file's
  size, so 512 MB would take about 1 GB for 1.6 s. Under the limit, a check
  stays under about 0.5 s and 0.5 GB.
- **A second run, for direction characters.** An archive named
  `photos[U+202E]gpj.zip`, holding `docs/invoice[U+202E]fdp.pdf.exe`.
  Predictions were hashed first (`283fcf74e9f64261`), and all held:
  - the heading and the reason each showed `[U+202E]`;
  - both notes appeared, read by the page's module from the classic
    `presentation.js`;
  - nothing in the console.
- **Mutation checks:** 24 single changes to the new code. The tests catch
  23.
  - **Three were caught only after tests were added:** method 99 without
    flag bit 0, bytes after the end record, and a quoted reason's codes on
    the page.
  - **The one they miss** removes the check that the directory lies before
    the end record. The parser then refuses the same files: past that
    point it meets the end record's signature, not a header's.
- **Not measured:**
  - the browser's own file chooser: the script set the input's file, as a
    choice does;
  - what `rel="noreferrer"` sends: the script made no request to
    VirusTotal;
  - a file saved by Office itself (the fixture's package is hand-written);
  - a file name with a direction character as Brave saves it.

  The Brave check covers the chooser and real files.

---

## Build notes for §4.3a, 2026-12-07

- **The code:**
  - `ftypBrands()`, `ISO_IMAGE_BRANDS` and `ISO_MEDIA_BRANDS` in
    `file-check/file-signatures.js`;
  - the kinds `iso-media` and `heif-image` in `detection/file-kinds.js`.
- **The check page has a seventh case,** `clip.mp4`: the maintainer's
  video's first box, then a `free` box of text, and no video.
- **Tests:** 1,951 pass. They include:
  - the maintainer's bytes;
  - QuickTime, iTunes, 3GPP, DASH and a camera maker's box with a base
    brand;
  - a HEIC and an AVIF box with base brands;
  - a 256-byte box;
  - boxes laid out wrong.

  One earlier near-miss, a QuickTime box, is now recognised and moved to
  these tests.
- **Mutation checks:** 9 single changes; the tests catch 9, one of them
  only after the new kind's category was pinned.
- **Measured in headed Brave 1.98.62,** predictions hashed first
  (`007d452234a10713`), all held:
  - `clip.mp4` and a 256-byte box as "a video or audio file in the MP4
    family";
  - a HEIC-style box as "a HEIF or AVIF image";
  - the six earlier files unchanged, findings included;
  - nothing in the console, and no request but the page's own modules.

---

## Brave check, 2026-12-07

By the maintainer, in Brave with this branch's extension loaded, read from
screenshots:

- **The check page's six files,** each chosen on the file check page, as
  the page predicts, word for word:
  - `invoice.pdf`: "Size: 2.0 KB", "It starts the way a Windows program
    does.", and "File doesn't match its name" (Medium) with its context
    line and two reasons;
  - `notes.pdf`: a PDF, and "WebSentinel found nothing to report about
    this file. That doesn't mean it's safe.";
  - `photos.zip`: "It holds 2 files and 1 folder.", "Among them: 1
    program or installer and 1 other.", and "Archive holds a file with a
    misleading name" (Medium), quoting `photos/invoice.pdf.exe`;
  - `private.zip`: "1 of its 2 files is protected with a password." (Low);
  - `report.docm`: "Office file contains macros" (Low);
  - `docs.zip`: nothing to report.

  Each fingerprint shown equals the scripted run's for the same file.
- **The dashboard's Downloads section:**
  - "Check a file", with its line;
  - with download checks on, "Checked 6 downloads ... None was a different
    kind of file than its name or address suggested."

  So the download check, which reads only names and addresses, passed the
  six, `invoice.pdf` among them (a `blob:` address promises nothing,
  decision 0012). The file check reports it.
- **A file of the maintainer's,** a 276 MB `.mp4`:
  - "This file is over 256 MB, so WebSentinel didn't work out its
    fingerprint.", as the check page says;
  - "WebSentinel doesn't recognise how it starts." **A gap, flag F36:**
    an ordinary video wasn't recognised as one.

  **Its first 32 bytes** (`xxd`, by the maintainer): an `ftyp` box with
  major brand `isom` and compatible brands `isom` and `iso2`. MIME
  Sniffing's MP4 check (§6.2.1) needs "mp4" among them, so the code did
  what the standard says. The MP4 Registration Authority registers `isom`
  as "All files based on the ISO Base Media File Format".

  The sentence the page wrote is true, and no finding depends on it.
- **VirusTotal, for `invoice.pdf`'s fingerprint:**
  - a report saying "3/63 security vendors flagged this file as
    malicious": Malwarebytes "Malware.Heuristic.2065", and TrendMicro and
    TrendMicro-HouseCall "Cryp_Xin1";
  - type EXE, tags "peexe" and "overlay", the name `invoice.pdf`, and a
    last analysis "2 minutes ago".

  The name and the fresh analysis show the file itself had just been
  uploaded, not only searched for. It holds no private text. Two things
  follow:
  - VirusTotal's own reading of the type matches the file check's: the
    file starts like a Windows program;
  - three engines call a file with no code "malicious". A scanner's word
    isn't a verdict on what a file does (decision 0047 §2), and WebSentinel
    shows none.

  The check page now says some antivirus products flag `invoice.pdf`.
- **The popup's Downloads section** shows "Check a file" under the
  checks' count.
- **Two files dropped at once:** "Drop one file at a time."
- **Not seen in the screenshots:**
  - a drop of one file;
  - Copy's "Copied" (VirusTotal's search box held the fingerprint);
  - Chrome.

  The scripted run measured a drop of one file (Build notes).

  **Note (2026-12-09):** the maintainer confirmed that Copy copies the
  fingerprint and that "Open VirusTotal" opens VirusTotal.

---

## Recheck of §4.3a, 2026-12-08

By the maintainer, in Brave with the amended extension loaded, read from
screenshots:
- **The maintainer's 276 MB video:** "It starts the way a video or audio
  file in the MP4 family does.", nothing to report, and no fingerprint
  (over 256 MB).
- **The check page's `clip.mp4`:** "Size: 104 bytes", the same line,
  nothing to report, with its fingerprint, Copy and Open VirusTotal.
- **Not seen:** a HEIC photo, which the scripted run measured.

The same day the maintainer asked which other kinds aren't identified.
The answer, measured, is flag F37.

---

## Sources

Read 2026-12-02.

- **Chrome:** Chrome for Developers, `chrome.downloads` reference. Google
  Chrome Help, "Choose your Safe Browsing protection level" (9890866) and
  "Google Chrome blocks some downloads" (6261569).
- **VirusTotal:** "Public vs Premium API"
  (docs.virustotal.com/reference/public-vs-premium-api, updated
  2025-12-23); "How it works" (docs.virustotal.com/docs/how-it-works);
  "Files" reference (a file's id "is its SHA256 hash"). Its terms of
  service and privacy policy pages gave no text.
- **MDN:** `SubtleCrypto.digest()`, `Blob.slice()`, `Blob.arrayBuffer()`,
  `<input type="file">`, "File drag and drop", `rel="noreferrer"`,
  `DecompressionStream`.
- **ZIP and file signatures:**
  - PKWARE, APPNOTE.TXT 6.3.10 (2022-11-01);
  - WHATWG, MIME Sniffing Standard (19 October 2026), §6.1, §6.2, §6.4,
    §7.1;
  - Microsoft, "PE Format";
  - M. Pietrek, "Inside Windows: An In-Depth Look into the Win32 Portable
    Executable File Format", MSDN Magazine, February 2002 (Microsoft Learn
    archive);
  - man-pages, elf(5);
  - Apple, xnu `EXTERNAL_HEADERS/mach-o/loader.h` and `fat.h`;
  - Microsoft, [MS-SHLLINK] ShellLinkHeader.
- **Office macros:**
  - Microsoft, [MS-OFFMACRO2] v20240820, §2.1.1.2, §2.2.1.3, §2.3.1.2;
  - "Open Packaging Conventions Overview";
  - "Macros from the internet are blocked by default in Office".
- **Direction characters:** MITRE ATT&CK T1036.002, "Masquerading:
  Right-to-Left Override" (6e).
- **The project's own:** `curriculum/WebSentinel_Project_Context.md` §3
  and §4; Lesson 10.13.1 §6 and §13; decisions 0008, 0012 and 0014.
