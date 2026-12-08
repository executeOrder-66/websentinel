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
    shows: ["It starts the way a Windows program does.", "File doesn't match its name (Medium)"]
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
  }
];
