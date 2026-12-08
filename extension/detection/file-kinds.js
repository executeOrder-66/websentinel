// What kind of file a file's first bytes show, in the file check (decision
// 0047 §4.3). The reader (file-check/file-signatures.js) matches the bytes
// and reports one of these ids; this table says which category of the
// file-type table (file-types.js) each belongs to, and how a sentence names
// it. It makes no claim about safety: a category says only what kind of file
// it is, as file-types.js's do.
//
// The sources for the bytes are in file-signatures.js.
//
// Decision 0048 (flag F37) added kinds in each risky category, so "File
// doesn't match its name" applies to them (§3.2), and everyday kinds that
// only name what a file is (§3.3, §3.4). One kind, "compound-file", has no
// category: its header can't tell an old Office document from an
// installer, so it's named and never a finding (§6c). The package kinds,
// read from a ZIP's list or its stored type rather than its start, are
// "java-archive" and those of §3.4.
//
// Decision 0049 added disk images known by their end, marked `end: true`
// so a sentence says "It ends the way ... does." (§3.2), an Android app read
// from a ZIP's list, and media from Chromium's checks (§3.3).

export const FILE_KINDS = Object.freeze({
  "windows-program": { category: "program", words: "a Windows program" },
  "linux-program": { category: "program", words: "a Linux program" },
  "mac-program": { category: "program", words: "a macOS program" },
  "windows-shortcut": { category: "shortcut", words: "a Windows shortcut" },
  "java-class": { category: "program", words: "a Java program (class file)" },
  "macos-package": { category: "program", words: "a macOS installer package (xar)" },
  script: { category: "script", words: "a script" },
  "iso-image": { category: "disk-image", words: "a disk image (ISO 9660)" },
  "vhdx-image": { category: "disk-image", words: "a virtual hard disk (VHDX)" },
  "dmg-image": { category: "disk-image", words: "a macOS disk image (DMG)", end: true },
  "vhd-image": { category: "disk-image", words: "a virtual hard disk (VHD)" },
  "vhd-footer": { category: "disk-image", words: "a virtual hard disk (VHD)", end: true },
  "android-app": { category: "program", words: "an Android app (APK)" },
  "compound-file": { category: null, words: "an older Office document or other compound file" },
  "java-archive": { category: "program", words: "a Java app (JAR)" },
  "word-document": { category: "document", words: "a Word document" },
  "excel-workbook": { category: "document", words: "an Excel workbook" },
  "powerpoint-presentation": { category: "document", words: "a PowerPoint presentation" },
  "odf-text": { category: "document", words: "an OpenDocument text document" },
  "odf-spreadsheet": { category: "document", words: "an OpenDocument spreadsheet" },
  "odf-presentation": { category: "document", words: "an OpenDocument presentation" },
  epub: { category: "document", words: "an e-book (EPUB)" },
  html: { category: "web-page", words: "a web page (HTML)" },
  xml: { category: "document", words: "an XML document" },
  text: { category: "document", words: "a text file" },
  pdf: { category: "document", words: "a PDF document" },
  postscript: { category: "document", words: "a PostScript document" },
  png: { category: "image", words: "a PNG image" },
  jpeg: { category: "image", words: "a JPEG image" },
  gif: { category: "image", words: "a GIF image" },
  webp: { category: "image", words: "a WebP image" },
  bmp: { category: "image", words: "a BMP image" },
  ico: { category: "image", words: "a Windows icon" },
  tiff: { category: "image", words: "a TIFF image" },
  psd: { category: "image", words: "a Photoshop image (PSD)" },
  ogg: { category: "media", words: "an Ogg audio or video file" },
  wave: { category: "media", words: "a WAVE audio file" },
  avi: { category: "media", words: "an AVI video" },
  aiff: { category: "media", words: "an AIFF audio file" },
  midi: { category: "media", words: "a MIDI file" },
  mp3: { category: "media", words: "an MP3 audio file" },
  mp4: { category: "media", words: "an MP4 video or audio file" },
  // Decision 0047 §4.3a (flag F36): a file in the format MP4 is built on,
  // known by the brands its first box names.
  "iso-media": { category: "media", words: "a video or audio file in the MP4 family" },
  "heif-image": { category: "image", words: "a HEIF or AVIF image" },
  webm: { category: "media", words: "a WebM video or audio file" },
  matroska: { category: "media", words: "a Matroska video or audio file (MKV)" },
  flac: { category: "media", words: "a FLAC audio file" },
  caf: { category: "media", words: "a Core Audio file (CAF)" },
  flv: { category: "media", words: "a Flash video (FLV)" },
  asf: { category: "media", words: "a Windows Media file (ASF)" },
  aac: { category: "media", words: "an AAC audio file" },
  ac3: { category: "media", words: "an AC-3 or E-AC-3 audio file" },
  "mpeg-ps": { category: "media", words: "an MPEG video (program stream)" },
  "mpeg-ts": { category: "media", words: "an MPEG transport stream" },
  jp2: { category: "image", words: "a JPEG 2000 image" },
  zip: { category: "archive", words: "a ZIP archive" },
  rar: { category: "archive", words: "a RAR archive" },
  gzip: { category: "archive", words: "a GZIP archive" },
  "zip-empty": { category: "archive", words: "an empty ZIP archive" },
  "7z": { category: "archive", words: "a 7z archive" },
  tar: { category: "archive", words: "a tar archive" },
  bzip2: { category: "archive", words: "a bzip2-compressed file" },
  xz: { category: "archive", words: "an xz-compressed file" },
  zstd: { category: "archive", words: "a Zstandard-compressed file" },
  cpio: { category: "archive", words: "a cpio archive" }
});

// The kind's entry, or null for one this table doesn't list ("not
// recognised"). Looked up with hasOwn, so "constructor" finds nothing.
export function fileKind(id) {
  return typeof id === "string" && Object.hasOwn(FILE_KINDS, id) ? FILE_KINDS[id] : null;
}
