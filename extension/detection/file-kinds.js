// What kind of file a file's first bytes show, in the file check (decision
// 0047 §4.3). The reader (file-check/file-signatures.js) matches the bytes
// and reports one of these ids; this table says which category of the
// file-type table (file-types.js) each belongs to, and how a sentence names
// it. It makes no claim about safety: a category says only what kind of file
// it is, as file-types.js's do.
//
// The sources for the bytes are in file-signatures.js.

export const FILE_KINDS = Object.freeze({
  "windows-program": { category: "program", words: "a Windows program" },
  "linux-program": { category: "program", words: "a Linux program" },
  "mac-program": { category: "program", words: "a macOS program" },
  "windows-shortcut": { category: "shortcut", words: "a Windows shortcut" },
  pdf: { category: "document", words: "a PDF document" },
  postscript: { category: "document", words: "a PostScript document" },
  png: { category: "image", words: "a PNG image" },
  jpeg: { category: "image", words: "a JPEG image" },
  gif: { category: "image", words: "a GIF image" },
  webp: { category: "image", words: "a WebP image" },
  bmp: { category: "image", words: "a BMP image" },
  ico: { category: "image", words: "a Windows icon" },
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
  zip: { category: "archive", words: "a ZIP archive" },
  rar: { category: "archive", words: "a RAR archive" },
  gzip: { category: "archive", words: "a GZIP archive" }
});

// The kind's entry, or null for one this table doesn't list ("not
// recognised"). Looked up with hasOwn, so "constructor" finds nothing.
export function fileKind(id) {
  return typeof id === "string" && Object.hasOwn(FILE_KINDS, id) ? FILE_KINDS[id] : null;
}
