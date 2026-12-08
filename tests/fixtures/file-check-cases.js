// The file check fixture's cases (decision 0047 §7). Shared by
// file-check-page.html, which builds each file in the browser and offers it
// as a download, and tests/file-check-page.test.js, which runs each through
// the file check's reader and rules. Change them here and both follow.
//
// The repository holds none of these files: each is built from the bytes
// below when the page opens. None is a real program or holds anything to
// run. The "PDF" that starts like a Windows program has only the two markers
// the reader checks ("MZ", and "PE\0\0" where offset 0x3C says) and a line of
// text; the archives hold short text files, stored, not compressed; the
// "password-protected" archive only has the flag set (bit 0, PKWARE's
// APPNOTE.TXT §4.4.4), and its text isn't encrypted at all.
//
// `kind`: the start the reader should find (detection/file-kinds.js), or
// null. `findings`: the findings' types, in the order the page lists them.
// `shows`: what the page should say, for the person doing the Brave check.

const FIXTURE_ENCODER = new TextEncoder();
const fixtureText = (text) => FIXTURE_ENCODER.encode(text);

const FIXTURE_CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function fixtureCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = FIXTURE_CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// A ZIP of stored entries (APPNOTE.TXT §4.3): a local header and the data for
// each, the central directory, and the end record.
// entries: [{ name, text = "", encrypted = false }]
function fixtureZip(entries) {
  const parts = [];
  let length = 0;
  const push = (bytes) => {
    parts.push(bytes);
    length += bytes.length;
  };
  const header = (values) => {
    const bytes = new Uint8Array(values.reduce((sum, [size]) => sum + size, 0));
    const view = new DataView(bytes.buffer);
    let at = 0;
    for (const [size, value] of values) {
      if (size === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value >>> 0, true);
      at += size;
    }
    return bytes;
  };

  const central = [];
  for (const entry of entries) {
    const name = fixtureText(entry.name);
    const data = fixtureText(entry.text ?? "");
    const flags = entry.encrypted ? 0x0001 : 0;
    const crc = fixtureCrc32(data);
    central.push({ name, flags, crc, size: data.length, offset: length });
    push(header([[4, 0x04034b50], [2, 20], [2, flags], [2, 0], [2, 0], [2, 0], [4, crc], [4, data.length], [4, data.length], [2, name.length], [2, 0]]));
    push(name);
    push(data);
  }
  const directoryOffset = length;
  for (const entry of central) {
    push(
      header([
        [4, 0x02014b50], [2, 20], [2, 20], [2, entry.flags], [2, 0], [2, 0], [2, 0], [4, entry.crc], [4, entry.size], [4, entry.size],
        [2, entry.name.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, entry.offset]
      ])
    );
    push(entry.name);
  }
  const directorySize = length - directoryOffset;
  push(header([[4, 0x06054b50], [2, 0], [2, 0], [2, central.length], [2, central.length], [4, directorySize], [4, directoryOffset], [2, 0]]));

  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// 2,048 bytes: "MZ", 0x80 at offset 0x3C, "PE\0\0" at 0x80, a line of text,
// and zeros. Not a program: there is no header after the signature, and no
// code.
function fixtureWindowsProgramLookalike() {
  const bytes = new Uint8Array(2048);
  bytes.set([0x4d, 0x5a]);
  new DataView(bytes.buffer).setUint32(0x3c, 0x80, true);
  bytes.set([0x50, 0x45, 0x00, 0x00], 0x80);
  bytes.set(fixtureText("WebSentinel file check fixture: this file only starts like a Windows program.\n"), 0x100);
  return bytes;
}

// Decision 0047 §4.3a (flag F36): an ftyp box like the maintainer's video's
// (24 bytes: "isom", minor version 0x200, then "isom" and "iso2"), then a
// "free" box holding a line of text. No video follows.
function fixtureIsoMediaStart() {
  const note = fixtureText("WebSentinel file check fixture: a video file's first box, and no video.\n");
  const bytes = new Uint8Array(24 + 8 + note.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 24, false);
  bytes.set(fixtureText("ftypisom"), 4);
  view.setUint32(12, 0x200, false);
  bytes.set(fixtureText("isomiso2"), 16);
  view.setUint32(24, 8 + note.length, false);
  bytes.set(fixtureText("free"), 28);
  bytes.set(note, 32);
  return bytes;
}

// Decision 0048 §3.2, §3.3 (flag F37): starts of the kinds it adds, each
// followed by a line of text. None is a real disk image, archive or video.
//   - ISO 9660: "CD001" at byte 32,769 (ECMA-119: volume descriptors from
//     logical sector 16, of 2,048 bytes), the descriptor's type byte before
//     it, and a note at the start;
//   - RAR 5.0: its 8-byte signature (RARLAB's technical note);
//   - Matroska: an EBML header with the DocType "matroska", laid out as in
//     a file ffmpeg made here.
function fixtureIsoStart() {
  const bytes = new Uint8Array(32774 + 64);
  bytes.set(fixtureText("WebSentinel file check fixture: only an ISO image's identifier, at byte 32,769.\n"), 0);
  bytes[32768] = 0x01;
  bytes.set(fixtureText("CD001"), 32769);
  return bytes;
}

function fixtureWithStart(start, note) {
  const text = fixtureText(note);
  const bytes = new Uint8Array(start.length + text.length);
  bytes.set(start, 0);
  bytes.set(text, start.length);
  return bytes;
}

const FIXTURE_RAR5_START = [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00];
const FIXTURE_MATROSKA_START = [
  0x1a, 0x45, 0xdf, 0xa3, 0xa3, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01, 0x42, 0xf2, 0x81,
  0x04, 0x42, 0xf3, 0x81, 0x08, 0x42, 0x82, 0x88, 0x6d, 0x61, 0x74, 0x72, 0x6f, 0x73, 0x6b, 0x61,
  0x42, 0x87, 0x81, 0x04, 0x42, 0x85, 0x81, 0x02
];

// Decision 0049 §3.1 to §3.3: none is a real photo, disk image, app or
// song.
//   - a JPEG's first bytes, padded to 256, then a ZIP: an archive after a
//     data file's own data;
//   - a start like a zlib-compressed DMG's, then a 512-byte UDIF trailer
//     ("koly", version 4, size 512), as libyal's "Mac OS disk image types"
//     describes and images made here by hdiutil end;
//   - a ZIP holding AndroidManifest.xml and classes.dex, as Android's APK
//     Analyzer shows an app;
//   - four ADTS frames of 509 bytes, each starting with the header F37's AAC
//     sample has.
function fixtureJpegThenZip() {
  const jpeg = new Uint8Array(256);
  jpeg.set([0xff, 0xd8, 0xff, 0xe0], 0);
  jpeg.set(fixtureText("WebSentinel file check fixture: a JPEG's first bytes, then a ZIP.\n"), 4);
  const zip = fixtureZip([{ name: "notes.txt", text: "WebSentinel file check fixture: a text file inside.\n" }]);
  const bytes = new Uint8Array(jpeg.length + zip.length);
  bytes.set(jpeg, 0);
  bytes.set(zip, jpeg.length);
  return bytes;
}

function fixtureDmgTrailer() {
  const bytes = new Uint8Array(2048 + 512);
  bytes.set([0x78, 0x01], 0);
  bytes.set(fixtureText("WebSentinel file check fixture: only a disk image's trailer, at the end.\n"), 2);
  const trailer = 2048;
  bytes.set(fixtureText("koly"), trailer);
  bytes.set([0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x02, 0x00], trailer + 4);
  return bytes;
}

function fixtureAdtsFrames() {
  const header = [0xff, 0xf1, 0x5c, 0x40, 0x3f, 0xbf, 0xfc];
  const bytes = new Uint8Array(509 * 4);
  for (let at = 0; at < bytes.length; at += 509) bytes.set(header, at);
  return bytes;
}

// An Office package's Content Types stream, naming the VBA Project part's
// content type ([MS-OFFMACRO2]). Written without its namespace, which the
// reader doesn't need.
const FIXTURE_CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  "<Types>" +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>' +
  "</Types>\n";

const FILE_CHECK_CASES = [
  {
    id: "program-named-pdf",
    title: "A \"PDF\" that starts like a Windows program",
    name: "invoice.pdf",
    build: fixtureWindowsProgramLookalike,
    kind: "windows-program",
    findings: ["file-name-mismatch"],
    shows: [
      "It starts the way a Windows program does.",
      "File doesn't match its name (Medium)",
      "WebSentinel read the file's first bytes. It didn't run the file or check what it does."
    ]
  },
  {
    id: "plain-pdf",
    title: "A PDF that starts like one (control)",
    name: "notes.pdf",
    build: () => fixtureText("%PDF-1.4\n% WebSentinel file check fixture: a PDF's first line, and nothing else.\n"),
    kind: "pdf",
    findings: [],
    shows: ["It starts the way a PDF document does.", "WebSentinel found nothing to report about this file. That doesn't mean it's safe."]
  },
  {
    id: "misleading-name-in-archive",
    title: "An archive holding a file named like a document",
    name: "photos.zip",
    build: () =>
      fixtureZip([
        { name: "photos/" },
        { name: "photos/beach.jpg", text: "WebSentinel file check fixture: text named like an image.\n" },
        { name: "photos/invoice.pdf.exe", text: "WebSentinel file check fixture: text named like a program.\n" }
      ]),
    kind: "zip",
    findings: ["archive-name-mismatch"],
    shows: [
      "It starts the way a ZIP archive does.",
      "It holds 2 files and 1 folder.",
      "Among them: 1 program or installer and 1 other.",
      "Archive holds a file with a misleading name (Medium)"
    ]
  },
  {
    id: "password-flag",
    title: "An archive whose files say they're protected with a password",
    name: "private.zip",
    build: () =>
      fixtureZip([
        { name: "letter.txt", text: "WebSentinel file check fixture: not encrypted, only flagged.\n", encrypted: true },
        { name: "readme.txt", text: "WebSentinel file check fixture.\n" }
      ]),
    kind: "zip",
    findings: ["archive-password"],
    shows: ["It starts the way a ZIP archive does.", "It holds 2 files.", "Archive is protected with a password (Low)"]
  },
  {
    id: "macro-project",
    title: "An Office file that declares a macro project",
    name: "report.docm",
    build: () =>
      fixtureZip([
        { name: "[Content_Types].xml", text: FIXTURE_CONTENT_TYPES },
        { name: "word/document.xml", text: "<document/>\n" }
      ]),
    kind: "zip",
    findings: ["office-macros"],
    shows: ["It starts the way a ZIP archive does.", "It holds 2 files.", "Office file contains macros (Low)"]
  },
  {
    id: "plain-archive",
    title: "An archive of ordinary files (control)",
    name: "docs.zip",
    build: () =>
      fixtureZip([
        { name: "readme.txt", text: "WebSentinel file check fixture.\n" },
        { name: "guide.pdf", text: "WebSentinel file check fixture: text named like a PDF.\n" }
      ]),
    kind: "zip",
    findings: [],
    shows: [
      "It starts the way a ZIP archive does.",
      "It holds 2 files.",
      "WebSentinel found nothing to report about this file. That doesn't mean it's safe."
    ]
  },
  {
    id: "mp4-family-video",
    title: "A video whose first box names the MP4 family's base brands (flag F36)",
    name: "clip.mp4",
    build: fixtureIsoMediaStart,
    kind: "iso-media",
    findings: [],
    shows: [
      "It starts the way a video or audio file in the MP4 family does.",
      "WebSentinel found nothing to report about this file. That doesn't mean it's safe."
    ]
  },
  {
    id: "disk-image-named-pdf",
    title: "A \"PDF\" that is laid out as a disk image (F37)",
    name: "manual.pdf",
    build: fixtureIsoStart,
    kind: "iso-image",
    findings: ["file-name-mismatch"],
    shows: [
      "It starts the way a disk image (ISO 9660) does.",
      "File doesn't match its name (Medium)",
      "WebSentinel read the file's first bytes. It didn't run the file or check what it does."
    ]
  },
  {
    id: "script-named-pdf",
    title: "A \"PDF\" that is a shell script (F37)",
    name: "statement.pdf",
    build: () => fixtureText("#!/bin/sh\n# WebSentinel file check fixture: a script's first line, and nothing it does.\n"),
    kind: "script",
    findings: ["file-name-mismatch"],
    shows: [
      "It starts the way a script does.",
      "File doesn't match its name (Medium)",
      "WebSentinel read the file's first bytes. It didn't run the file or check what it does."
    ]
  },
  {
    id: "java-app-named-jpg",
    title: "An \"image\" that is a ZIP holding a Java app's manifest (F37)",
    name: "photo.jpg",
    build: () =>
      fixtureZip([
        { name: "META-INF/MANIFEST.MF", text: "Manifest-Version: 1.0\n" },
        { name: "Hello.class", text: "WebSentinel file check fixture: text named like a class file.\n" }
      ]),
    kind: "zip",
    findings: ["file-name-mismatch"],
    shows: [
      "It starts the way a ZIP archive does.",
      "It's a ZIP archive holding a Java manifest (META-INF/MANIFEST.MF), as a Java app (JAR) does.",
      "File doesn't match its name (Medium)",
      "WebSentinel read the archive's list of files. It didn't run the file or check what it does."
    ]
  },
  {
    id: "rar5",
    title: "A RAR 5 archive's start (F37)",
    name: "backup.rar",
    build: () => fixtureWithStart(FIXTURE_RAR5_START, "WebSentinel file check fixture: only a RAR 5 signature.\n"),
    kind: "rar",
    findings: [],
    shows: ["It starts the way a RAR archive does.", "WebSentinel found nothing to report about this file. That doesn't mean it's safe."]
  },
  {
    id: "matroska",
    title: "A Matroska video's start (F37)",
    name: "movie.mkv",
    build: () => fixtureWithStart(FIXTURE_MATROSKA_START, "WebSentinel file check fixture: only a Matroska header.\n"),
    kind: "matroska",
    findings: [],
    shows: [
      "It starts the way a Matroska video or audio file (MKV) does.",
      "WebSentinel found nothing to report about this file. That doesn't mean it's safe."
    ]
  },
  {
    id: "text",
    title: "A plain text file (F37)",
    name: "readme.txt",
    build: () => fixtureText("WebSentinel file check fixture: a line of plain text.\n"),
    kind: "text",
    findings: [],
    shows: ["It starts the way a text file does.", "WebSentinel found nothing to report about this file. That doesn't mean it's safe."]
  },
  {
    id: "photo-with-archive",
    title: "A JPEG with a ZIP archive after it (F37, decision 0049)",
    name: "holiday.jpg",
    build: fixtureJpegThenZip,
    kind: "jpeg",
    findings: ["hidden-archive"],
    shows: [
      "It starts the way a JPEG image does.",
      "It holds a ZIP archive after its first 256 bytes.",
      "File holds an archive after its own data (Low)"
    ]
  },
  {
    id: "disk-image-trailer-named-pdf",
    title: "A \"PDF\" that ends the way a macOS disk image does (F37, decision 0049)",
    name: "manual2.pdf",
    build: fixtureDmgTrailer,
    kind: "dmg-image",
    findings: ["file-name-mismatch"],
    shows: [
      "It ends the way a macOS disk image (DMG) does.",
      "File doesn't match its name (Medium)",
      "WebSentinel read the file's last bytes. It didn't run the file or check what it does."
    ]
  },
  {
    id: "android-app-named-jpg",
    title: "An \"image\" that is a ZIP holding an Android app's manifest and code (F37, decision 0049)",
    name: "photo2.jpg",
    build: () =>
      fixtureZip([
        { name: "AndroidManifest.xml", text: "WebSentinel file check fixture: text named like an app's manifest.\n" },
        { name: "classes.dex", text: "WebSentinel file check fixture: text named like an app's code.\n" }
      ]),
    kind: "zip",
    findings: ["file-name-mismatch"],
    shows: [
      "It starts the way a ZIP archive does.",
      "It's a ZIP archive holding AndroidManifest.xml and classes.dex, as an Android app (APK) does.",
      "File doesn't match its name (Medium)",
      "WebSentinel read the archive's list of files. It didn't run the file or check what it does."
    ]
  },
  {
    id: "aac",
    title: "AAC audio's frames (F37, decision 0049)",
    name: "song.aac",
    build: fixtureAdtsFrames,
    kind: "aac",
    findings: [],
    shows: ["It starts the way an AAC audio file does.", "WebSentinel found nothing to report about this file. That doesn't mean it's safe."]
  }
];
