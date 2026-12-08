# WebSentinel — Hidden Archives and the Rest of F37

**Date:** 2026-12-08
**Status:** Accepted 2026-12-08 by the maintainer ("approve"), taken as
§6's recommended choices, A for all five. Built and measured in headed Brave
the same day (Build notes, below). Brave-checked by the maintainer the same
day: as predicted, with one fault found: "File doesn't match its name" said
WebSentinel read the file's first bytes when its evidence came from the
file's end or the archive's list of files (flag F38, Brave check, below).
Amended by §3.2a the same day, at the maintainer's request ("fix it");
measured in headed Brave, and rechecked by the maintainer the same day.

**What's open.** Flag F37 after decision 0048. The maintainer asked:
"draft decision for F37". Of F37's 84 samples, 15 still aren't recognised,
and five things are still open:
- **hidden tails:** an archive joined to the end of another file;
- **DMG, VHD, `.msi` and APK;**
- **Windows Media, AAC, AC-3, MPEG streams, JPEG 2000, Apple icons, TGA and
  `cpio`;**
- **scripts without "#!",** which read as text;
- **a PDF with bytes before its header, and Safari web archives.**

**Why it needs a decision:**
- **A new finding,** for an archive hidden after a file's own data.
- **New kinds in risky categories:** Mac and Windows disk images, and
  Android apps. "File doesn't match its name" reaches them.
- **New kinds of source:**
  - two implementations, Chromium's media checks;
  - for DMG, an independent reference, since no Apple description was
    found.
- **What can't be done,** closed as accepted limits with their reasons.

---

## 1. What's left

| Kind | F37's sample | Today |
| --- | --- | --- |
| An archive after other data | `image-with-zip.jpg` | "a JPEG image"; the archive isn't listed |
| Mac disk image | a compressed and a blank `.dmg` | not recognised |
| Windows Media | `.wma`, `.wmv`, `.asf` | not recognised |
| AAC, AC-3 | `.aac`, `.ac3` | not recognised |
| MPEG streams | `.mpg`, `.ts` | not recognised |
| JPEG 2000, `cpio` | `.jp2`, `.cpio` | not recognised |
| Apple icon, TGA, web archive, a PDF with bytes before its header | `.icns`, `.tga`, `.webarchive`, a `.pdf` | not recognised |
| VHD, `.msi`, APK | none made here | VHD not recognised; `.msi` read as "an older Office document or other compound file"; APK as "a Java app" when signed, else a ZIP |

---

## 2. What was read and measured, 2026-12-08

### 2.1 Hidden archives

- **Where a ZIP's list sits** (PKWARE's APPNOTE.TXT, decision 0047 §3):
  the central directory comes just before the end record, and the end
  record states its size and its offset.
- **Measured:** on F37's `image-with-zip.jpg` (a 226-byte JPEG, then a
  ZIP):
  - the end record is at byte 567 and says its directory starts at byte
    179;
  - the directory really starts at 405, where its size puts it, so the
    ZIP starts 226 bytes in;
  - a central header signature is there.

  Info-ZIP's `unzip` says the same: "226 extra bytes at beginning or within
  zipfile (attempting to process anyway)".
- **MITRE ATT&CK T1027.009,** Embedded Payloads: "Adversaries may embed
  payloads within other files to conceal malicious content from
  defenses."

### 2.2 Disk images and apps

- **DMG.** No Apple description of its layout was found. The libyal
  project's "Mac OS disk image types" (Joachim Metz, an independent
  forensics reference) says:
  - "The UDIF resource file (UDIFResourceFile) is 512 bytes of size";
  - its signature is "koly", and 512 is at offset 8;
  - it's the "Resource file at the end of the image file" in compressed
    images.

  **Measured** on seven images made here by `hdiutil`:

  | Format | Starts with | Last 512 bytes |
  | --- | --- | --- |
  | UDZO (zlib) | `78 01` | "koly", 512 |
  | ULFO (LZFSE) | "bvxn" | "koly", 512 |
  | UDBZ (bzip2) | "BZh1" | "koly", 512 |
  | ULMO (xz) | `FD 37 7A 58` | "koly", 512 |
  | UDRO (read-only) | zeros | "koly", 512 |
  | UDRW (read-write) | zeros | no trailer |
  | UDSP (sparse) | "sprs" | no trailer |

  - **Downloads are covered:** every read-only image carries the trailer,
    and a downloaded DMG is one of those.
  - **The trailer is checked first:** a bzip2- or xz-compressed image
    starts as plain bzip2 or xz files do.
- **VHD,** Microsoft's Virtual Hard Disk Image Format Specification
  (October 2006):
  - "Microsoft uses the conectix string to identify this file as a hard
    disk image";
  - "the hard disk footer can exist in the last 511 or 512 bytes of the
    file";
  - in a dynamic disk, "the footer is mirrored as a header at the front of
    the file".

  Not measured: no tool here makes a VHD.
- **APK,** Android's APK Analyzer page:
  - "APKs are files that follow the ZIP file format";
  - the manifest "is normally a binary file within the APK";
  - it shows `classes.dex` among an APK's files.

  The DEX format page gives DEX's own magic ("dex\n039\0" today). No APK
  was made here.

### 2.3 Everyday kinds

- **Chromium's `media/base/container_names.cc`** ("Copyright 2013 The
  Chromium Authors", BSD-style licence):
  - **AAC in ADTS:** sync word 0xfff, layer 0, sampling-frequency index
    not 15, frame length over 0, walking every frame read;
  - **AC-3 and E-AC-3,** citing "ATSC Standard: Digital Audio Compression
    (AC-3, E-AC-3) Doc. A/52:2012":
    - both start with the sync word 0x0b77;
    - AC-3: `fscod` not 3, `frmsizecod` under 38, `bsid` under 10;
    - E-AC-3: `strmtyp` not 3, `bsid` from 11 to 16;
  - **ASF (Windows Media):** the 16-byte header object GUID, `30 26 B2 75
    8E 66 CF 11 A6 D9 00 AA 00 62 CE 6C`;
  - **MPEG program streams** (citing ISO/IEC 13818-1): the pack start code
    `00 00 01 BA`, then MPEG-1's or MPEG-2's pack header;
  - **MPEG transport streams:** the sync byte 0x47 at every packet, of 188,
    192, 204 or 208 bytes. Chromium also reads each packet's PID and
    adaptation field.

  **Measured on F37's samples:**
  - `.aac` starts `FF F1`, `.ac3` `0B 77`;
  - `.wma`, `.wmv` and `.asf` start with the GUID;
  - `.mpg` starts `00 00 01 BA 21`, an MPEG-1 pack;
  - `.ts` has 0x47 at bytes 0, 188, 376, 564 and 752.
- **JPEG 2000:** the Library of Congress's format description gives its
  start as `00 00 00 0C 6A 50 20 20 0D 0A 87 0A`, the signature box, then
  the file type box. F37's `.jp2` starts so.
- **`cpio`:** POSIX `pax`, "cpio Interchange Format": `c_magic` "070707",
  6 octets. F37's `.cpio` starts so.

### 2.4 Not found

- **The `.msi` installer's root class ID,** which would tell it from an
  old Office document: Microsoft's Windows Installer pages name no class
  ID.
- **No specification read** for Apple icons (`.icns`), TGA, Safari web
  archives, or a PDF whose header comes after other bytes. ISO 32000 puts
  the header first. Readers that allow bytes before it do so beyond the
  standard.

---

## 3. The change

### 3.1 Archives hidden after other data (6a)

For a file that doesn't start like a ZIP, the reader looks for a ZIP's end
record in its last 65,557 bytes, as it does for a ZIP:
- **Where the directory really is:** if the directory doesn't sit where the
  record says but sits right before the record, as its size puts it, the
  ZIP starts that many bytes later than the record says.
- **Reading it:** the reader lists it with every offset moved by that
  much, but only if a central header is there. Everything else is as for
  a ZIP (decision 0047 §4.2): no unpacking, the same caps.
- **What runs on it:** the archive rules, that is misleading names,
  passwords, macros and packages.
- **The page:** "It holds a ZIP archive after its first 226 bytes."

**A new finding, "File holds an archive after its own data"**
(`hidden-archive`), Low, when the file starts as data: an image, a
document, audio or video, a web page or an archive.
- **Reason:** "It starts the way a JPEG image does, and holds a ZIP
  archive after its first 226 bytes."
- **Last reason:** "WebSentinel read the archive's list of files. It
  didn't unpack or run any of them."
- **Context line:** "A file can carry another inside it. MITRE ATT&CK
  lists embedding files in others as a way to hide them."
- **A program with an archive after it** gets the line, not the finding:
  a program's own data can be anything.

### 3.2 Disk images and apps (risky categories)

| Kind | Recognised by | Category | Words |
| --- | --- | --- | --- |
| Mac disk image (6b) | its last 512 bytes start "koly", with 512 at offset 8; checked before the start | disk image | "a macOS disk image (DMG)" |
| Windows virtual disk | "conectix" at 0 (dynamic), or at the start of the last 512 or 511 bytes (fixed) | disk image | "a virtual hard disk (VHD)" |
| Android app (6c) | a ZIP whose list holds `AndroidManifest.xml` and `classes.dex`; checked before a Java app's manifest, which signed APKs hold too | program | "an Android app (APK)" |

- **A kind known by its end** reads "It ends the way a macOS disk image
  (DMG) does."
- **In the finding:** "Its name ends in ".pdf", which is a document, but it
  ends the way a macOS disk image (DMG) does."

### 3.2a What the last reason says was read (amended 2026-12-08, flag F38)

**What the Brave check found.** "File doesn't match its name" always ended
with decision 0047's reason: "WebSentinel read the file's first bytes. It
didn't run the file or check what it does." Two kinds of its evidence don't
come from there:
- **`manual2.pdf`** is known by its last 512 bytes, the DMG trailer. The
  finding said "it ends the way a macOS disk image (DMG) does", then that
  WebSentinel read the file's first bytes.
- **`photo2.jpg`** is known by its archive's list of files, which a ZIP
  keeps at its end. So is a Java app, since decision 0048 §3.2.

**The change.** The last reason names the part of the file the evidence
came from, then says, as before, "It didn't run the file or check what it
does.":
- **a kind known by its start:** "WebSentinel read the file's first
  bytes.";
- **a kind known by its end** (a DMG, a fixed VHD): "WebSentinel read the
  file's last bytes.";
- **an app known by its list of files** (Java, Android): "WebSentinel read
  the archive's list of files.";
- **two of these at once,** both, in the order of the reasons above it. A
  program with a Java app after it reads "WebSentinel read the file's first
  bytes and the archive's list of files.";
- **a double extension,** whose evidence is the name: the first bytes, as
  decision 0047 had it.

**What doesn't change:**
- which files get the finding;
- its severity, its other reasons and its context line.

The check page lists the sentence for each of its six cases with the
finding.

### 3.3 Everyday kinds (6d)

| Kind | Recognised by | Category | Words |
| --- | --- | --- | --- |
| Windows Media | the ASF GUID's 16 bytes | audio or video | "a Windows Media file (ASF)" |
| AAC | ADTS frames, Chromium's checks, walked through the first 4,096 bytes | audio or video | "an AAC audio file" |
| AC-3, E-AC-3 | the first frame header, Chromium's checks | audio or video | "an AC-3 or E-AC-3 audio file" |
| MPEG program stream | `00 00 01 BA`, then MPEG-1's (`0010`) or MPEG-2's (`01`) pack header bits | audio or video | "an MPEG video (program stream)" |
| MPEG transport stream | 0x47 at every packet through the first 4,096 bytes, at least 5, packets of 188, 192, 204 or 208 bytes | audio or video | "an MPEG transport stream" |
| JPEG 2000 | its 12-byte signature box | image | "a JPEG 2000 image" |
| `cpio` | "070707" | archive | "a cpio archive" |

**Simpler than Chromium's,** and said so in the code:
- AC-3's frames aren't walked, since that needs A/52's frame-size table,
  not read here;
- a transport stream's PIDs and adaptation fields aren't read.

**Predicted on F37's samples:** 15 not recognised today; 5 after:
- the blank read-write DMG, a disk's raw bytes;
- the PDF with bytes before its header;
- the web archive;
- the Apple icon;
- the TGA.

### 3.4 Accepted limits (6e)

Each closed with its reopen condition:
- **`.msi` told from an old Office document:** the compound file's
  header doesn't say which, and no Microsoft source was found for the
  root class ID that would. Reopen when one is.
- **Apple icons, TGA, Safari web archives:** no specification read.
  Reopen with one.
- **A PDF whose header comes after other bytes:** ISO 32000 puts the
  header first. Reopen with a published description of how readers treat
  it.
- **Scripts without "#!":** a file's text can't say it's a script. Its
  name is the check, through the name table.

### 3.5 What else changes, and what doesn't

- **Only the file check changes.** The name table doesn't, so pages and
  downloads don't.
- **The reader reads the last 512 bytes of each file,** one more slice. A
  file already starting like a ZIP gets nothing new.
- **Nothing is sent, stored or asked for.**

---

## 4. Hard boundaries

1. **Secrets:** nothing typed is read. The file check reads what the
   person chose, as now.
2. **Local-first:** nothing is sent.
3. **Permissions:** none added.
4. **Claims:**
   - a reason names the bytes or names it found, and what kind they are;
   - the hidden-archive finding says where the archive is, never that
     it's harmful;
   - its context line says what such files can be used for;
   - "File doesn't match its name" says which part of the file it read
     (§3.2a).

---

## 5. Testing

- **Node:**
  - **hidden archives:**
    - a JPEG, a PDF and a text file with a ZIP after them give the
      finding;
    - a macOS program with a ZIP after it gives the line only;
    - an ordinary ZIP is unchanged;
    - a truncated tail, a directory that isn't where its size says, and
      a wrong signature give nothing;
  - **DMG:** the seven `hdiutil` images' last 512 bytes;
  - **VHD:** dynamic, fixed with 512 bytes and fixed with 511, written
    from Microsoft's layout;
  - **APK:** a ZIP with `AndroidManifest.xml` and `classes.dex`, signed
    and not;
  - **everyday kinds:** F37's samples' bytes, with near-misses;
  - **the finding's wording** against the banned-word list.
- **F37's samples again,** predictions hashed first: 15 not recognised to
  5, and `image-with-zip.jpg` with the new finding.
- **The check page:** new cases built in the browser:
  - a photo with a ZIP after it;
  - `manual2.pdf`, ending with a DMG trailer;
  - `photo2.jpg`, an APK-like ZIP;
  - an AAC start.
- **Mutation checks,** and the maintainer's Brave check.

---

## 6. The maintainer's choices

- **6a, hidden archives:**
  - **A (recommended): listed, with a Low finding when the file starts as
    data,** and the line alone for a program;
  - **B: listed, no finding;**
  - **C: left out.**
- **6b, DMG:**
  - **A (recommended): recognised by the "koly" trailer.** The source is
    an independent reference, not Apple, and seven images made here bear
    it out;
  - **B: still left out,** as decision 0048 §6d had it, for want of an
    Apple source.
- **6c, Android apps:**
  - **A (recommended): a ZIP holding both `AndroidManifest.xml` and
    `classes.dex`,** a program, so "File doesn't match its name" reaches
    it;
  - **B: left as a ZIP, or "a Java app" when signed.**
- **6d, the everyday kinds of §3.3:**
  - **A (recommended): all,** from Chromium's checks and the published
    signatures;
  - **B: only those with a published specification:** JPEG 2000, `cpio`,
    and AC-3 (ATSC A/52, through Chromium's citation).
- **6e, the limits of §3.4:**
  - **A (recommended): closed as accepted limits,** each with its reopen
    condition;
  - **B: kept open.**

---

## 7. Not in it

- **Unpacking,** or listing what's inside RAR, 7z, tar or `cpio`
  archives, or an archive hidden in a format other than ZIP.
- **Telling `.msi` from old Office** (§3.4).
- **AMR, DTS and the other containers Chromium checks** that F37's samples
  didn't include.
- **Sending or storing anything.**

---

## Build notes, 2026-12-08

**What was built:**
- **Hidden archives** (`file-check/zip-directory.js`, `file-reader.js`):
  - `listZip()` finds a list that lies right before its end record, as
    its size puts it, when it isn't where the record says. It needs a
    central header there, moves every offset by the bytes before it, and
    returns them as `prefix`;
  - the reader tries this for every file that doesn't start as a ZIP, and
    keeps it only when something comes first.
- **The kinds** (`file-check/file-signatures.js`,
  `detection/file-kinds.js`):
  - the last 512 bytes, read for DMG's trailer and VHD's footer;
  - a dynamic VHD's start;
  - Windows Media, AAC, AC-3 and E-AC-3, MPEG program and transport
    streams, JPEG 2000 and `cpio`;
  - Android apps as a package.
- **The finding** `hidden-archive` (`detection/hidden-archive-rule.js`).
- **Wording:** "ends the way" for kinds known by their end, and the page's
  lines for a hidden archive and an Android app.
- **The check page:** four new cases, `holiday.jpg`, `manual2.pdf`,
  `photo2.jpg` and `song.aac`.
- **Tests:** 1,990 pass.

**Where the build differs from §3, or fills it in:**
- **A dynamic VHD is reported by its start.** It carries its footer at
  both ends, and the start reads more naturally.
- **The file's own data decides its kind** when the whole start matches
  nothing. A short text with a ZIP after it has the ZIP's bytes in its
  first 4,096, so only the bytes before the archive are read, and it's "a
  text file".
- **A hidden archive in ZIP64 form isn't read.** Its locator's offset
  would need moving too, and none was measured.

**Measured, 2026-12-08:**
- **F37's 84 samples,** predictions hashed first (`bf50b29bad58842c`):
  - all 84 as predicted; not recognised, 15 before and 5 now;
  - `image-with-zip.jpg` gives "File holds an archive after its own
    data".
- **Seven `hdiutil` images:** all 7 as predicted. The five read-only
  formats read as DMGs; read-write and sparse don't.
- **The `invoice.pdf` disguises:** 7 of 10 give "File doesn't match its
  name", the DMG now among them. The `.doc` and the `.bat` and `.js`
  scripts don't, as §3.4 has it.
- **The check page's 17 cases** in headed Brave 1.98.62: all 17 as the
  cases file predicts, nothing in the console.
  - **A mistake of mine:** the hashed predictions file
    (`360d4c7595ee860d`) was malformed. My script pulled the cases'
    expected lines out with a pattern, which paired one name wrongly.
  - **The comparison used the cases file itself,** loaded as the tests
    load it. It was last changed at 12:47:53, before the run's results
    at 12:50:23.
- **Mutation checks:** 23 single changes; the tests catch 22. The one
  missed removes the header check where the moved directory starts; the
  list parser then refuses the same files, since the first header's
  signature is wrong.

---

## Build notes for §3.2a, 2026-12-08

- **The code:** `detection/file-name-mismatch-rule.js` builds the last
  reason from the parts its evidence came from. `FILE_READ_REASON`, the
  first bytes, stays for a start and for a double extension.
- **The check page** lists that sentence for its six cases with "File
  doesn't match its name". Its test checks each is the finding's last
  reason.
- **Tests:** 1,991 pass. A new one covers:
  - a fixed VHD;
  - a double extension on a DMG's bytes;
  - a program with a Java app after it;
  - a DMG's end with an Android app's list of files.
- **Mutation checks:** 12 single changes; the tests catch 12.
- **Measured in headed Brave 1.98.62,** predictions taken from the cases
  file as the tests load it, and hashed first (`748663496b6f72af`). All 17
  cases were as predicted:
  - "the file's last bytes" for `manual2.pdf`;
  - "the archive's list of files" for `photo.jpg` and `photo2.jpg`;
  - "the file's first bytes" for `invoice.pdf`, `manual.pdf` and
    `statement.pdf`;
  - everything else as in the Build notes' run;
  - nothing in the console, and no request but the page's own.

---

## Brave check, 2026-12-08

By the maintainer, in Brave with this branch's extension loaded, read from
screenshots:

- **The check page's four new cases,** each as the page predicts. Each
  fingerprint equals the scripted run's for the same file:
  - `holiday.jpg`:
    - "Size: 424 bytes";
    - "It starts the way a JPEG image does.";
    - "It holds a ZIP archive after its first 256 bytes.";
    - "It holds 1 file.";
    - "File holds an archive after its own data" (Low), with its context
      line and two reasons;
  - `manual2.pdf`: "Size: 2.5 KB", "It ends the way a macOS disk image
    (DMG) does.", and "File doesn't match its name" (Medium);
  - `photo2.jpg`:
    - "Size: 364 bytes";
    - a ZIP holding `AndroidManifest.xml` and `classes.dex`, "as an
      Android app (APK) does";
    - "It holds 2 files.";
    - "File doesn't match its name" (Medium);
  - `song.aac`: "Size: 2.0 KB", "It starts the way an AAC audio file
    does.", and nothing to report.
- **A DMG of the maintainer's,** a 366 MB download:
  - "It ends the way a macOS disk image (DMG) does.";
  - nothing to report, since its name says it's a disk image;
  - no fingerprint, since it's over 256 MB.
- **A fault, flag F38:** both "File doesn't match its name" findings ended
  "WebSentinel read the file's first bytes. It didn't run the file or
  check what it does." `manual2.pdf` is known by its last bytes, and
  `photo2.jpg` by its archive's list of files. Fixed by §3.2a.
- **Not seen:**
  - a VHD or an APK of the maintainer's;
  - Chrome.

---

## Recheck of §3.2a, 2026-12-08

By the maintainer, in Brave with the amended extension loaded, read from
screenshots. Each fingerprint equals the scripted run's for the same file:
- **`manual2.pdf`:** "File doesn't match its name" (Medium), its last line
  "WebSentinel read the file's last bytes. It didn't run the file or check
  what it does."
- **`photo2.jpg` and `photo.jpg`** ("Size: 320 bytes", the Java app): the
  same finding, each ending "WebSentinel read the archive's list of files.
  It didn't run the file or check what it does."
- **Everything else on the three** as in the Brave check.

---

## Sources

Read 2026-12-08.

- PKWARE, APPNOTE.TXT 6.3.10 (decision 0047's reading).
- Info-ZIP's `unzip`, its own message on the sample (measured).
- MITRE ATT&CK, T1027.009 "Embedded Payloads".
- J. Metz, libyal/libmodi, "Mac OS disk image types" (independent).
- Microsoft, "Virtual Hard Disk Image Format Specification" (October
  2006).
- Android Developers, the APK Analyzer page
  (developer.android.com/studio/debug/apk-analyzer); the Android Open
  Source Project's DEX format page
  (source.android.com/docs/core/runtime/dex-format).
- Chromium, `media/base/container_names.cc`, and through it ATSC A/52:2012
  and ISO/IEC 13818-1.
- Library of Congress, format description fdd000143 (JPEG 2000's JP2
  file format).
- The Open Group, `pax`, "cpio Interchange Format".
- **Measured:** F37's 84 samples, and seven disk images made by `hdiutil`
  (macOS 26.6.2).
