# WebSentinel — More File Kinds and Names (F37)

**Date:** 2026-12-08
**Status:** Accepted 2026-12-08 by the maintainer ("approved"), taken as
§6's recommended choices, A for all six. Built and measured in headed Brave
the same day (Build notes, below), and Brave-checked by the maintainer the
same day (Brave check, below).

**What's open.** Flag F37, measured 2026-12-08:
- 84 sample files were made on this Mac with its own tools and Homebrew's
  `ffmpeg`;
- the file check recognises 32 of them by how they start, and not the
  other 52;
- it names a few wrongly;
- the shared name table misses many common extensions.

The maintainer asked for a decision on three of the fixes proposed with
it ("commit and draft decision for 1-3"):
1. the name table;
2. kinds that run or install software, and the Java mix-up;
3. everyday kinds.

**Why it needs a decision:**
- **The name table is shared** (decision 0012). New names change the page
  scan's "Download with a misleading file name", the download check's
  finding and the file check's two name findings, not only the file check.
- **New content kinds widen "File doesn't match its name"** (decision
  0047).
- **The sources are new:** two published lists of risky file types, and
  about twenty format specifications.

**Not in it,** from F37's other groups:
- hidden tails (an archive joined to the end of another file);
- listing what's inside RAR, 7z or tar archives.

---

## 1. What F37 found

| Group | Examples | Today |
| --- | --- | --- |
| Run or install | `.dmg`, `.iso`, `.pkg`, old Office (`.doc`), scripts | Not recognised. Renamed `invoice.pdf`, none gives "File doesn't match its name"; only real programs do |
| Named wrongly | A Java `.class` file; a text file starting "BM"; `.docx`, `.odt`, `.epub` | "a macOS program"; "a BMP image"; "a ZIP archive" |
| Everyday | RAR 5, `.7z`, `.tar`, `.xz`; `.mkv`, `.flac`, an untagged MP3; `.tiff`, `.psd`; text | "WebSentinel doesn't recognise how it starts." |
| Names | `msix`, `vhd`, `command`; `heic`, `flac`, `gz` | Not in the table, so `photo.heic.exe` and `invoice.pdf.vhd` give no finding anywhere |

---

## 2. What was read and measured, 2026-12-08

### 2.1 Names

- **Microsoft Support, "Blocked attachments in Outlook".** Its table "File
  types blocked in Outlook" describes each type. Among them:
  - `.appx` "Windows application package file";
  - `.application` "ClickOnce Deployment Manifest File";
  - `.appref-ms` "ClickOnce Application Reference File";
  - `.cpl` "Windows Control Panel Extension (Microsoft)";
  - `.jnlp` "Java Network Launching Protocol";
  - `.msu` "Windows Update File";
  - `.xll` "Excel Addin";
  - `.ksh` "UNIX Shell Script", `.csh` "csh Script", `.pyw` "Python
    Script";
  - `.wsh` "Windows Script Host Settings File";
  - `.url` "Internet Location", `.scf` "Windows Explorer Command";
  - `.settingcontent-ms` "Windows Shortcut file";
  - `.vhd` "Virtual Hard Disk", `.vhdx` "Virtual Hard Disk Extended";
  - `.cab` "Windows Cabinet File", `.chm` "Compiled HTML Help", `.mht`
    and `.mhtml` "Web HTM".

  One reason covers them all: "One of the most common ways of transmitting
  computer viruses is through file attachments." Not on it: `.msix`,
  `.appinstaller`, `.dll`, `.one`, `.psm1`.
- **Chromium's `download_file_types.asciipb`** (version_id 70, in
  `components/safe_browsing/content/resources/download_file_types/`):
  - on Mac, `command`, `scpt`, `applescript` and `mpkg` ("An alias for PKG
    files, opened by the Mac installer") at `ALLOW_ON_USER_GESTURE`;
  - on Windows, `msix` at `ALLOW_ON_USER_GESTURE`, and `dll`
    `DANGEROUS`;
  - no entry for `tool`, `appinstaller` or `one`.
- **IANA's media types registry** has the data types: `image/heic`,
  `image/avif`, `image/tiff`, `audio/flac`, `application/gzip`,
  `application/zstd`, `application/vnd.rar`, the OpenDocument types, and
  the Office main parts' types.
- **This repository's list of top-level domains**
  (`detection/top-level-domains.js`): of the candidates, `cab`, `ws` and
  `one` are also endings of web addresses. So are `com` and `app` (left
  out of the table) and `sh`, `py`, `zip` and `mov` (in it).

### 2.2 Kinds that run or install

- **ISO 9660,** ECMA-119 (6th edition, December 2025):
  - volume descriptors are recorded in consecutive logical sectors
    "starting with the logical sector number 16";
  - bytes 2 to 6 of each "shall be CD001".

  Measured at byte 32,769 (16 times 2,048, plus 1) on two images made here.
- **VHDX,** [MS-VHDX]: the file type identifier is "stored at offset zero
  of the file", and its signature "MUST be 0x7668647866696C65", that is,
  "vhdxfile".
- **Compound files,** [MS-CFB]:
  - the header signature "MUST be set to the value 0xD0, 0xCF, 0x11,
    0xE0, 0xA1, 0xB1, 0x1A, 0xE1";
  - the header's CLSID "MUST be set to all zeroes", so the header doesn't
    say what the file holds.

  A `.doc` made here starts with the signature.
- **macOS packages,** Apple's xar sources (`xar.h.in`):
  - `XAR_HEADER_MAGIC 0x78617221`, which is "xar!";
  - the note "xar is a deprecated file format".

  A `.pkg` made here by `pkgbuild` starts with it.
- **Java apps,** Oracle's JAR File Specification: `META-INF/MANIFEST.MF`,
  "The manifest file that is used to define package related data."
- **Java programs,** the JVM Specification SE 21 §4.1:
  - `magic` "has the value 0xCAFEBABE";
  - major versions start at 45, and Java SE 21 supports 45 to 65.

  Measured here:
  - a class file's second four bytes read 65;
  - a macOS universal program's read 2, its number of programs (xnu's
    `fat.h`, `nfat_arch`).
- **Scripts,** execve(2): an interpreter script is a text file "whose
  first line is of the form: #!interpreter [optional-arg]".

### 2.3 Everyday kinds

- **RAR 5** (RARLAB): "RAR 5.0 signature consists of 8 bytes: 0x52 0x61
  0x72 0x21 0x1A 0x07 0x01 0x00". RAR 4.x's is 7. WinRAR 7.00's notes:
  "Creating archives in RAR 4.x format isn't supported anymore."
- **7z,** 7-Zip's `7zFormat.txt`:
  `kSignature[6] = {'7', 'z', 0xBC, 0xAF, 0x27, 0x1C}`.
- **tar,** POSIX `pax`'s ustar header: `magic` at offset 257, 6 octets,
  "ustar" followed by NUL.
- **xz** (format 1.2.1): Header Magic Bytes `FD 37 7A 58 5A 00`.
- **Zstandard** (RFC 8878): `Magic_Number` 0xFD2FB528, little-endian.
- **bzip2** (manual 1.0.8): "the correct magic bytes ('B' 'Z' 'h')".
- **Matroska:**
  - RFC 8794: the EBML header's ID is 0x1A45DFA3;
  - RFC 9559: "The docType of the EBML Header MUST be "matroska"".
- **FLAC** (RFC 9639): it starts with "fLaC" (0x664C6143).
- **Core Audio** (Apple's CAF specification): `mFileType` "must be set to
  'caff'".
- **Flash video** (Adobe's FLV specification 10.1): "An FLV file shall
  begin with the FLV header": 'F', 'L', 'V'.
- **TIFF** (TIFF 6.0): byte order "II" or "MM", then "An arbitrary but
  carefully chosen number (42)".
- **Photoshop** (Adobe's file format specification): "Signature: always
  equal to '8BPS'".
- **WHATWG MIME Sniffing** (2 December 2026):
  - **§6.2.3, MP3 without an ID3 tag:** an MP3 frame header, then another
    where the first frame's size says.
  - **§7.1, HTML:** the HTML rows ("<!DOCTYPE HTML", "<HTML", "<HEAD",
    "<SCRIPT" and the rest, each ending in a space or ">"), after leading
    whitespace bytes.
  - **§7.1, XML:** "<?xml", after leading whitespace bytes.
  - **§7.1, byte-order marks:** these give text/plain.
  - **The text rule:** "If resource's resource header contains no binary
    data bytes, return "text/plain"".
- **BMP** (Microsoft, BITMAPFILEHEADER): `bfType` "must be 0x4d42 (the
  ASCII string "BM")", and `bfReserved1` and `bfReserved2` "Reserved; must
  be zero."
- **OpenDocument** (OASIS ODF 1.3 Part 2): the "mimetype" file "shall be
  the first file of the zip file" and "shall not be compressed", with no
  extra field. Its content, the document's media type, is at byte 38.
- **EPUB** (W3C EPUB 3.3): the mimetype file comes first, holds
  "application/epub+zip", isn't compressed or encrypted, and has no extra
  field.
- **Office:**
  - [MS-OFFMACRO2] names the macro-enabled main parts' types, such as
    `application/vnd.ms-word.document.macroEnabled.main+xml`;
  - IANA names the ordinary ones, such as
    `application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml`,
    which a `.docx` made here declares.

### 2.4 Not found or not read

- **DMG:** no Apple description of its layout found, and two independent
  ones couldn't be fetched. Of two images `hdiutil` made here, the
  compressed one ends with a block starting "koly"; the blank one doesn't.
- **VHD** (not VHDX): Microsoft's specification is a Word document, not
  read.
- **Windows Installer (`.msi`):** Microsoft's pages name "an installation
  database, a summary information stream, and data streams", not the
  container.
- **Android (`.apk`):** where a package keeps its manifest wasn't found.
- **Windows Media (`.wmv`, `.wma`):** Microsoft says "The Header Object is
  mandatory and appears at the beginning of every ASF file", without its
  identifier.
- **RTF, JPEG 2000, AAC, AC-3, MPEG streams:** not read.

---

## 3. The change

### 3.1 The name table (`detection/file-types.js`)

| Category | Added | Source |
| --- | --- | --- |
| program | `appx`, `application`, `cpl`, `jnlp`, `msu`, `xll` | Outlook |
| program | `msix`, `dll`, `mpkg` | Chromium |
| script | `ksh`, `csh`, `pyw`, `wsh` | Outlook |
| script | `command`, `scpt`, `applescript` | Chromium (Mac) |
| shortcut | `url`, `scf`, `settingcontent-ms`, `appref-ms` | Outlook |
| disk image | `vhd`, `vhdx` | Outlook |
| document | `docm`, `xlsm`, `pptm`, `odt`, `ods`, `odp`, `epub` | each format's specification |
| image | `heic`, `heif`, `avif`, `tif`, `tiff`, `psd` | |
| audio or video | `m4v`, `flac`, `aac`, `wma`, `wmv`, `flv`, `3gp`, `mpg`, `mpeg`, `opus`, `mka`, `caf` | |
| archive | `tar`, `gz`, `tgz`, `bz2`, `xz`, `zst`, `cab` | |
| web page (6b) | `html`, `htm` | |

**What's left out, and why:**
- **`ws` and `one`:** they're also endings of web addresses, as `com` and
  `app` are. `.one` is on neither list.
- **`cab`** is also a web address ending, but it goes on the data side,
  as an archive. A data name only promises, so the concern behind leaving
  out `com` doesn't arise: a path ending in a domain name read as a
  program.
- **`chm`, `mht`, `mhtml`:** on Outlook's list, but "Compiled HTML Help"
  and "Web HTM" are none of the four risky kinds.
- **`tool`, `appinstaller`, `psm1`:** on neither list.
- **`ts`:** it's also TypeScript's source files.

**What it changes:** the data categories make no claim about safety, as
now. A reason reads, for instance: "Its name ends in ".vhd", which is a
disk image, though the ".pdf" before it makes it look like a document."

### 3.2 Kinds that run or install (the file check)

Each is in a risky category, so "File doesn't match its name" applies.

| Kind | Recognised by | Category | Words |
| --- | --- | --- | --- |
| ISO 9660 | "CD001" at byte 32,769 (one more 5-byte read, when the file is that long) | disk image | "a disk image (ISO 9660)" |
| VHDX | "vhdxfile" at 0 | disk image | "a virtual hard disk (VHDX)" |
| macOS package | "xar!" at 0 | program | "a macOS installer package (xar)" |
| Java program | CA FE BA BE, then a second word of 45 or more, a class file's version | program | "a Java program (class file)" |
| macOS universal program | CA FE BA BE, then under 45 | program | as now |
| Java app | a ZIP whose list holds `META-INF/MANIFEST.MF` | program | "a Java app (JAR)" |
| script | "#!" at 0 | script | "a script" |

**A Java app is known from its list, not its start,** so its lines say
so:
- "It's a ZIP archive holding a Java manifest (META-INF/MANIFEST.MF), as a
  Java app (JAR) does."
- In the finding: "Its name ends in ".jpg", which is an image, but it
  holds a Java app's manifest (META-INF/MANIFEST.MF)."

**Compound files (6c):** `D0 CF 11 E0 A1 B1 1A E1` gives "an older Office
document or other compound file". It's in no category, so no finding:
the header can't say whether it's a document or an installer.

**Still not recognised:**
- DMG (6d), VHD, and `.msi` as itself;
- APK;
- scripts without "#!", which read "a text file" (§3.3).

### 3.3 Everyday kinds (what the page says)

| Kind | Recognised by | Category | Words |
| --- | --- | --- | --- |
| RAR 5 | its 8 bytes | archive | "a RAR archive" |
| 7z | its 6 bytes | archive | "a 7z archive" |
| tar | "ustar" at 257 | archive | "a tar archive" |
| bzip2 | "BZh" | archive | "a bzip2-compressed file" |
| xz | its 6 bytes | archive | "an xz-compressed file" |
| Zstandard | `28 B5 2F FD` | archive | "a Zstandard-compressed file" |
| empty ZIP | "PK" `05 06` | archive | "an empty ZIP archive" |
| Matroska | EBML header, DocType "matroska" | audio or video | "a Matroska video or audio file (MKV)" |
| FLAC | "fLaC" | audio or video | "a FLAC audio file" |
| MP3 without a tag | MIME Sniffing §6.2.3 | audio or video | "an MP3 audio file", as now |
| Core Audio | "caff" | audio or video | "a Core Audio file (CAF)" |
| Flash video | "FLV" | audio or video | "a Flash video (FLV)" |
| TIFF | "II" `2A 00` or "MM" `00 2A` | image | "a TIFF image" |
| Photoshop | "8BPS" | image | "a Photoshop image (PSD)" |
| HTML (6e) | MIME Sniffing's HTML rows | web page | "a web page (HTML)" |
| XML (6e) | "<?xml" | document | "an XML document" |
| text (6e) | a byte-order mark, or no binary data bytes in what was read | document | "a text file" |

- **The order:** every binary start is checked first, and text last. A
  file is called text only when nothing else matched.
- **MIME Sniffing §6.2.3's second check** reads "skipped-bytes is greater
  than s - length". With `s` at 0 that's true for every file, so the
  check would never match. The build reads it as `length - s`, its
  evident meaning, and says so in the code.

### 3.4 Two wrong names, not in the three asked for (6f)

- **BMP:** bytes 6 to 9 must also be zero (`bfReserved1`,
  `bfReserved2`), so a text file starting "BM" isn't "a BMP image".
- **Office, OpenDocument and EPUB files are named as what they are:**
  - "a Word document", "an Excel workbook" or "a PowerPoint
    presentation", from the Content Types stream already read for
    macros;
  - "an OpenDocument text document", "spreadsheet" or "presentation", and
    "an e-book (EPUB)", from the uncompressed mimetype file at byte 38.

### 3.5 What else changes, and what doesn't

- **New names can raise findings on pages and downloads:** a link to
  `invoice.pdf.vhd`, or a download of `photo.heic.exe`, now gets one. Real
  pages are measured before and after (§5).
- **Nothing new is sent, stored or asked for.** The reader reads one more
  5-byte slice, for ISO images.

---

## 4. Hard boundaries

1. **Secrets:** nothing typed is read. The file check reads what the
   person chose, as now.
2. **Local-first:** nothing is sent. The lists and specifications are
   bundled as tables in the code.
3. **Permissions:** none added.
4. **Claims:**
   - a reason names the extension or the bytes and what kind they are;
   - the data categories make no claim about safety;
   - nothing says a file is harmful.

---

## 5. Testing

- **Node:**
  - **each new start,** from the F37 samples' bytes written as hex in the
    tests (no binary files), with near-misses: "#" without "!",
    "CD001" one byte off, "xar" without "!", CA FE BA BE with 2 and with
    65, "ustar" at 256;
  - **the name additions, and the ones left out;**
  - **`invoice.pdf` disguises:** ISO, VHDX, xar, JAR, class file and "#!"
    now give "File doesn't match its name". A compound file, a text file
    and a DMG don't;
  - **the link rule and the download check** with new names;
  - **MIME Sniffing's MP3 steps,** with frames from each rate table.
- **The F37 samples again,** predictions hashed first. 52 of 84 aren't
  recognised today. Predicted after: 14 (`.aac`, `.ac3`, `.asf`, `.wma`,
  `.wmv`, `.mpg`, `.ts`, two DMGs, the PDF with bytes before its header,
  `.webarchive`, `.icns`, `.jp2`, `.tga`). Some will read "a text file":
  the ASCII `cpio` and `ar` archives among them.
- **Real pages** in headed Brave, before and after: decision 0038's 25
  front pages and decision 0045's 19 download, news and video sites.
  Predicted: no new "Download with a misleading file name". Hashed first.
- **The check page:** new cases, each built in the browser:
  - an ISO start, a file of 32,774 bytes;
  - `invoice.pdf` starting "#!/bin/sh";
  - `photo.jpg`, a ZIP with `META-INF/MANIFEST.MF`;
  - a RAR 5 start, a Matroska start, and a text file.
- **Mutation checks,** and the maintainer's Brave check.

---

## 6. The maintainer's choices

- **6a, the name table's scope:**
  - **A (recommended): the table in §3.1,** with risky names only where
    Outlook's or Chromium's list names them and their category is clear;
  - **B: the risky names only;**
  - **C: the data names only.**
- **6b, web pages:**
  - **A (recommended): a data category "a web page",** for `html` and
    `htm`, and for HTML content (§3.3). `report.html.exe` then gets a
    finding;
  - **B: as documents;**
  - **C: left out.**
- **6c, compound files** (old Office, perhaps installers):
  - **A (recommended): named, not a finding.** The header can't tell a
    document from an installer;
  - **B: left unrecognised.**
- **6d, DMG:**
  - **A (recommended): left out.** No published layout was found, and one
    of the two images made here had no trailer;
  - **B: compressed images recognised by their "koly" trailer,** on
    measurement alone.
- **6e, text:**
  - **A (recommended): HTML, XML and text, by MIME Sniffing's rules;**
  - **B: text stays unrecognised.**
- **6f, the two wrong names in §3.4** (not in the three asked for):
  - **A (recommended): included,** since they're small and in the same
    files;
  - **B: later.**

---

## 7. Not in it

- **Hidden tails:** an archive joined to the end of another file (F37).
- **Listing what's inside** RAR, 7z or tar archives.
- **DMG, VHD, `.msi` or APK identification;** Windows Media, AAC, AC-3,
  MPEG streams, JPEG 2000 and icons.
- **Macros in old Office files.**
- **Sending or storing anything.**

---

## Build notes, 2026-12-08

**What was built:**
- **The name table** (`detection/file-types.js`): §3.1's additions, and a
  data category "web-page". `describeFileKind()` gives web pages no file
  kind, so Inspect Mode's note stays as decision 0008 §5 has it: a `.html`
  page address isn't described as a download.
- **The kinds** (`detection/file-kinds.js`), with "compound-file" in no
  category (§6c A).
- **The starts** (`file-check/file-signatures.js`):
  - §3.2: ISO through 5 bytes the reader reads at 32,769; Java and macOS
    universal programs told apart by their second word; "#!";
  - §3.3: RAR 5, 7z, tar, bzip2, xz, Zstandard, an empty ZIP, Matroska,
    FLAC, MP3 without a tag, CAF, FLV, TIFF, PSD, and HTML, XML and text
    last;
  - §3.4: BMP's zero bytes.
- **The packages** (`file-check/file-reader.js`, `zip-directory.js`): a
  Java app, then Office (from the Content Types stream, now read once for
  both its macro project and its main part), then OpenDocument or EPUB
  (from the stored mimetype entry). An empty ZIP is listed too.
- **The finding** (`detection/file-name-mismatch-rule.js`): a Java app
  named like data, with the manifest as its evidence.
- **The page's package line** (`file-check/file-check.js`).
- **Tests:** a new `tests/file-types.test.js`, additions to the signature,
  reader, rule and page tests, and six new cases on the check page. 1,973
  pass.

**Where the build differs from §3:**
- **MP3 without a tag follows Mozilla's `mp3sniff.c`, not MIME Sniffing
  §6.2.3 as written.**
  - **What happened:** I ran §6.2.3, with the "s - length" typo of §3.3
    read as "length - s", on five MP3s made here (MPEG-1 at 44.1 and 48
    kHz, MPEG-2 at 22.05 and 16 kHz, MPEG-2.5 at 11.025 kHz). It matched
    two, and both by chance: its frame sizes (261 to 522) weren't where
    the next frames were.
  - **Its three slips,** each against Firefox's source (read 2026-12-08,
    MPL 2.0):
    - the frame sync rejects a header only when both bytes are wrong
      ("is not 0xff and ... is not 0xe0"), where `is_mp3` needs both
      right;
    - it takes the MPEG-1 bitrates for MPEG-2 and 2.5 (`version & 0x01`
      the wrong way round);
    - its frame-size scale is 72 for version 1, where `mp3_framesize`
      uses 72 for MPEG-2 and 2.5 and 144 for MPEG-1.
  - **The result:** with Firefox's reading, all five matched, at frame
    sizes of 417, 576, 104, 108 and 104 bytes. AAC, AC-3, JPEG, text and
    MPEG streams didn't.
  - **Tests:** a test puts each slip back, and fails.
- **Core Audio and Flash video need one more byte than their name:**
  - Core Audio, its version, 1 in the header layout and in the file made
    here;
  - Flash video, its version byte, 1, the specification's own example.

  So a text starting "caffeine" or "FLV" stays text.
- **The prediction of §5 was refined before the run:** 15 kinds not
  recognised, not 14, since the ASCII `cpio` archive made here holds a NUL
  at byte 82 and so isn't text.

**Measured, 2026-12-08:**
- **F37's 84 samples** with this reader, predictions hashed first
  (`4e05ea87c6870974`): all 84 as predicted. Not recognised: 52 before,
  15 now. Those 15 are `.aac`, `.ac3`, `.asf`, `.wma`, `.wmv`, `.mpg`,
  `.ts`, two DMGs, `cpio`, the PDF with bytes before its header,
  `.webarchive`, `.icns`, `.jp2` and `.tga`.
- **The `invoice.pdf` disguises:** 6 of 10 give "File doesn't match its
  name", against 2 before: the ISO, the macOS package, the Java class
  file, the Java app, the `#!` script and the macOS program. The DMG, the
  `.doc`, and the `.bat` and `.js` scripts (text without "#!") don't, as
  §3.2 and §6 have it.
- **Real pages,** in a second headed Brave with WebSentinel loaded and a
  throwaway profile, predictions hashed first (`e324656b1879cdf8`):
  - the 44 pages of decisions 0038 and 0045, all loaded;
  - 18,271 links read in the page, none followed;
  - the link rule's double-extension test found 0 with the old table and
    0 with the new, as predicted. The new names raise no finding there.
- **The check page's 13 cases** in headed Brave 1.98.62, predictions
  hashed first (`e7661c562fab660e`): all 13 as predicted, nothing in the
  console.
- **Mutation checks:** 25 single changes to the new code; the tests catch
  all 25. They include the standard's three MP3 slips put back.

---

## Brave check, 2026-12-08

By the maintainer, in Brave with this branch's extension loaded, read from
screenshots of the file check page:

| File | Size | It starts the way ... does | Finding |
| --- | --- | --- | --- |
| `manual.pdf` | 32 KB | a disk image (ISO 9660) | File doesn't match its name (Medium) |
| `statement.pdf` | 88 bytes | a script | File doesn't match its name (Medium) |
| `photo.jpg` | 320 bytes | a ZIP archive; then "It's a ZIP archive holding a Java manifest (META-INF/MANIFEST.MF), as a Java app (JAR) does." and "It holds 2 files." | File doesn't match its name (Medium), with the manifest as its evidence |
| `backup.rar` | 64 bytes | a RAR archive | none |
| `movie.mkv` | 96 bytes | a Matroska video or audio file (MKV) | none |
| `readme.txt` | 54 bytes | a text file | none |

- **All as predicted,** each reason word for word.
- **The bytes match:** each fingerprint shown equals the SHA-256 of the
  same case built by the cases file in Node. So the page built the files
  the Node test reads.
- **Not seen:** a file of the maintainer's own of the new kinds, which the
  F37 samples measured; Chrome.

---

## Sources

Read 2026-12-08.

- **Lists of risky types:**
  - Microsoft Support, "Blocked attachments in Outlook";
  - Chromium,
    `components/safe_browsing/content/resources/download_file_types/download_file_types.asciipb`
    (version_id 70), and its README;
  - E. Lawrence, "Download blocking by file type" (textslashplain.com,
    2021, updated 2024), for the danger levels' meanings.
- **Registries:** IANA, Media Types; this repository's
  `detection/top-level-domains.js`.
- **Specifications:**
  - ECMA-119 6th edition (December 2025);
  - Microsoft [MS-VHDX], [MS-CFB], [MS-OFFMACRO2];
  - BITMAPFILEHEADER (Microsoft Learn);
  - Apple, xar `xar.h.in`, and the CAF specification;
  - Oracle, JAR File Specification and JVM Specification SE 21 §4.1;
  - man-pages, execve(2);
  - RARLAB, RAR 5.0 technical note and WinRAR's release notes;
  - 7-Zip, `7zFormat.txt`;
  - The Open Group, `pax` (ustar);
  - the .xz file format 1.2.1;
  - RFC 8878 (Zstandard), RFC 8794 (EBML), RFC 9559 (Matroska), RFC 9639
    (FLAC);
  - the bzip2 1.0.8 manual;
  - Adobe, FLV specification 10.1 and the Photoshop file format;
  - TIFF 6.0;
  - WHATWG, MIME Sniffing (2 December 2026);
  - OASIS, ODF 1.3 Part 2;
  - W3C, EPUB 3.3.
- **Measured:** flag F37's 84 samples (`docs/integration-review.md`).
