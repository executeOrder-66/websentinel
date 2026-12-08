// How a file starts, matched against fixed byte patterns (decision 0047
// §4.3, widened by decision 0048 §3.2 to §3.4). Observation only: it
// returns which known start a file has, as an id of detection/file-kinds.js,
// or null. It decides nothing about the file. Pure: it reads only the bytes
// it's given.
//
// Sources, read 2026-12-02 (decision 0047) unless marked 2026-12-08
// (decision 0048):
//   - Windows programs: Microsoft's "PE Format": "At location 0x3c, the stub
//     has the file offset to the PE signature", which is "PE\0\0". The
//     MS-DOS header's first two bytes, "MZ", are from Microsoft Learn's
//     archived MSDN Magazine article (Pietrek, February 2002): "e_magic ...
//     needs to be set to the value 0x5A4D". Both are required here, so a
//     text that happens to start with "MZ" isn't a program.
//   - Linux programs: elf(5), the first four bytes of e_ident.
//   - macOS programs: xnu's mach-o/loader.h (MH_MAGIC, MH_CIGAM, MH_MAGIC_64,
//     MH_CIGAM_64) and mach-o/fat.h (FAT_MAGIC, FAT_CIGAM, and nfat_arch,
//     the count of programs that follows FAT_MAGIC).
//   - Java programs (2026-12-08): the JVM Specification SE 21 §4.1: magic
//     "has the value 0xCAFEBABE", the same four bytes as FAT_MAGIC, and
//     major versions start at 45. So CA FE BA BE followed by a second word
//     of 45 or more is a class file, and under 45, a macOS universal
//     program. Measured: 65 for a class file, 2 for a universal program.
//   - Windows shortcuts: [MS-SHLLINK] ShellLinkHeader: "HeaderSize ... MUST
//     be 0x0000004C" and "LinkCLSID ... MUST be
//     00021401-0000-0000-C000-000000000046", its bytes laid out as [MS-DTYP]
//     §2.3.4.2's GUID packet (Data1 to Data3 little-endian).
//   - ISO 9660 (2026-12-08): ECMA-119 6th edition: volume descriptors are
//     recorded "starting with the logical sector number 16", and bytes 2 to
//     6 of each "shall be CD001": byte 32,769 with 2,048-byte sectors, where
//     two images made here have it. The reader passes those 5 bytes in.
//   - VHDX (2026-12-08): [MS-VHDX]: the file type identifier is "stored at
//     offset zero of the file", signature "vhdxfile".
//   - Compound files (2026-12-08): [MS-CFB]: the header signature "MUST be
//     set to the value 0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1".
//   - macOS packages (2026-12-08): Apple's xar.h.in, XAR_HEADER_MAGIC
//     0x78617221, "xar!".
//   - Scripts (2026-12-08): execve(2): an interpreter script's "first line
//     is of the form: #!interpreter [optional-arg]".
//   - Archives (2026-12-08): RARLAB, RAR 5.0's 8 bytes beside RAR 4.x's 7;
//     7-Zip's 7zFormat.txt, kSignature; POSIX pax, ustar's magic at offset
//     257; the .xz format 1.2.1, Header Magic Bytes; RFC 8878, Zstandard's
//     Magic_Number 0xFD2FB528, little-endian; the bzip2 1.0.8 manual, "the
//     correct magic bytes ('B' 'Z' 'h')"; PKWARE's APPNOTE, an empty ZIP
//     being its end record alone (0x06054b50).
//   - Audio and video (2026-12-08): RFC 8794, the EBML header 0x1A45DFA3,
//     and RFC 9559, Matroska's docType "matroska"; RFC 9639, FLAC's "fLaC";
//     Apple's CAF specification, mFileType 'caff' then mFileVersion, 1 in
//     the file measured here; Adobe's FLV specification 10.1, 'F' 'L' 'V'
//     then the version, "for example, 0x01 for FLV version 1".
//   - MP3 without an ID3 tag (2026-12-08): MIME Sniffing §6.2.3 describes
//     a frame header and a second one a frame later, but as written it
//     matched 2 of 5 real MP3s made here, and only by chance: its frame
//     sync accepts either byte ("and" for "or"), it takes the MPEG-1
//     bitrates for MPEG-2, and its frame-size scale is the wrong way round.
//     Mozilla's mp3sniff.c (Firefox, MPL 2.0), which the steps follow,
//     reads them as below, and matched all 5. Decision 0048's build notes.
//   - Images (2026-12-08): TIFF 6.0, "II" or "MM" then 42; Adobe's
//     Photoshop file format, "Signature: always equal to '8BPS'";
//     BITMAPFILEHEADER (Microsoft), bfType "BM", and bfReserved1 and
//     bfReserved2 "Reserved; must be zero" (bytes 6 to 9).
//   - Everything else: the WHATWG MIME Sniffing Standard: §6.1 (images),
//     §6.2 (audio and video, with §6.2.1's MP4 steps and §6.2.2's WebM
//     check), §6.4 (archives) and §7.1 (PDF, PostScript; and, read
//     2026-12-08, the HTML and XML rows after leading whitespace bytes, the
//     byte order mark rows, and text/plain when there are "no binary data
//     bytes"). The WebM check is simpler than §6.2.2: the EBML header, then
//     the DocType id and "webm" in the first 38 bytes. Matroska's is the
//     same with "matroska", which files made here have at byte 24.
//   - The MP4 family beyond MIME Sniffing's rule (decision 0047 §4.3a, flag
//     F36): the MP4 Registration Authority's list of brands
//     (mp4ra.org/registered-types/brands, 291 entries, last updated November
//     20, 2026; read 2026-12-07), each with the specification that
//     registers it (mp4ra.org/references). See ISO_MEDIA_BRANDS below.

// How many bytes the reader takes from the start of a file.
export const HEAD_BYTES = 4096;
// Where ISO 9660's "CD001" is, with 2,048-byte sectors, and its length.
export const ISO_IDENTIFIER_OFFSET = 32769;
export const ISO_IDENTIFIER_LENGTH = 5;

// [pattern, kind]. A null byte in a pattern matches anything (the
// standard's mask byte 00).
const PATTERNS = [
  [[0x7f, 0x45, 0x4c, 0x46], "linux-program"],
  [[0xfe, 0xed, 0xfa, 0xce], "mac-program"],
  [[0xfe, 0xed, 0xfa, 0xcf], "mac-program"],
  [[0xce, 0xfa, 0xed, 0xfe], "mac-program"],
  [[0xcf, 0xfa, 0xed, 0xfe], "mac-program"],
  [[0xbe, 0xba, 0xfe, 0xca], "mac-program"],
  [[0x4c, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46], "windows-shortcut"],
  [[0x76, 0x68, 0x64, 0x78, 0x66, 0x69, 0x6c, 0x65], "vhdx-image"],
  [[0x78, 0x61, 0x72, 0x21], "macos-package"],
  [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], "compound-file"],
  [[0x25, 0x50, 0x44, 0x46, 0x2d], "pdf"],
  [[0x25, 0x21, 0x50, 0x53, 0x2d, 0x41, 0x64, 0x6f, 0x62, 0x65, 0x2d], "postscript"],
  [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "png"],
  [[0xff, 0xd8, 0xff], "jpeg"],
  [[0x47, 0x49, 0x46, 0x38, 0x37, 0x61], "gif"],
  [[0x47, 0x49, 0x46, 0x38, 0x39, 0x61], "gif"],
  [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50], "webp"],
  [[0x00, 0x00, 0x01, 0x00], "ico"],
  [[0x00, 0x00, 0x02, 0x00], "ico"],
  [[0x49, 0x49, 0x2a, 0x00], "tiff"],
  [[0x4d, 0x4d, 0x00, 0x2a], "tiff"],
  [[0x38, 0x42, 0x50, 0x53], "psd"],
  [[0x46, 0x4f, 0x52, 0x4d, null, null, null, null, 0x41, 0x49, 0x46, 0x46], "aiff"],
  [[0x49, 0x44, 0x33], "mp3"],
  [[0x4f, 0x67, 0x67, 0x53, 0x00], "ogg"],
  [[0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06], "midi"],
  [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x41, 0x56, 0x49, 0x20], "avi"],
  [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x41, 0x56, 0x45], "wave"],
  [[0x66, 0x4c, 0x61, 0x43], "flac"],
  [[0x63, 0x61, 0x66, 0x66, 0x00, 0x01], "caf"],
  [[0x46, 0x4c, 0x56, 0x01], "flv"],
  [[0x50, 0x4b, 0x03, 0x04], "zip"],
  [[0x50, 0x4b, 0x05, 0x06], "zip-empty"],
  [[0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00], "rar"],
  [[0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00], "rar"],
  [[0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], "7z"],
  [[0x1f, 0x8b, 0x08], "gzip"],
  [[0x42, 0x5a, 0x68], "bzip2"],
  [[0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00], "xz"],
  [[0x28, 0xb5, 0x2f, 0xfd], "zstd"]
].map(([pattern, kind]) => Object.freeze({ pattern, kind }));

function startsWith(bytes, pattern, at = 0) {
  if (bytes.length < at + pattern.length) return false;
  return pattern.every((byte, index) => byte === null || bytes[at + index] === byte);
}

const ascii = (text) => [...text].map((character) => character.charCodeAt(0));

// Where a Windows program's "PE\0\0" should be: the 32-bit little-endian
// offset at 0x3C, when the file starts with "MZ" and has one. Else null.
export function peSignatureOffset(head) {
  if (!(head instanceof Uint8Array) || head.length < 0x40 || head[0] !== 0x4d || head[1] !== 0x5a) return null;
  return new DataView(head.buffer, head.byteOffset, head.byteLength).getUint32(0x3c, true);
}

const PE_SIGNATURE = [0x50, 0x45, 0x00, 0x00];
const ISO_IDENTIFIER = ascii("CD001");

// MIME Sniffing §6.2.1, "matches the signature for MP4".
function isMp4(bytes) {
  if (bytes.length < 12) return false;
  const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  if (bytes.length < boxSize || boxSize % 4 !== 0) return false;
  if (!startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4)) return false;
  const MP4 = [0x6d, 0x70, 0x34];
  if (startsWith(bytes, MP4, 8)) return true;
  for (let offset = 16; offset < boxSize; offset += 4) {
    if (startsWith(bytes, MP4, offset)) return true;
  }
  return false;
}

// The brands a file's first box names, when it's an ftyp box laid out as
// MIME Sniffing §6.2.1 reads one: its size (32-bit big-endian) at 0, a
// multiple of 4, at least 16 and inside the bytes read; "ftyp" at 4; the
// major brand at 8; the minor version at 12; compatible brands from 16 to
// the box's end. Null for anything else.
export function ftypBrands(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16) return null;
  const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  if (boxSize < 16 || boxSize % 4 !== 0 || boxSize > bytes.length) return null;
  if (!startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4)) return null;
  const brand = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const brands = [brand(8)];
  for (let offset = 16; offset < boxSize; offset += 4) brands.push(brand(offset));
  return brands;
}

// Brands from the MP4 Registration Authority's list, by the specification
// it names for each:
//   - images: HEIF (ISO/IEC 23008-12), AVIF, MIAF (ISO/IEC 23000-22) and
//     J2KHEIF (ISO/IEC 15444-16). Checked first: a photo's box often names
//     a base-format brand too;
//   - video and audio: ISO (ISO/IEC 14496-12, "All files based on the ISO
//     Base Media File Format"), MP4v2 (ISO/IEC 14496-14), QT ("QuickTime
//     File format. Apple Inc."), iTunes, 3GPP, 3GPP-DASH, 3GPP-TVP,
//     3GPP-VR, 3GPP2, DASH (ISO/IEC 23009-1) and CMAF (ISO/IEC 23000-19).
// Brands of other specifications (cameras' own, OMAF, broadcast formats and
// the rest) aren't listed: a file naming only those isn't recognised.
export const ISO_IMAGE_BRANDS = new Set([
  // HEIF
  "1pic", "avci", "avcs", "evbi", "evbs", "evmi", "evms", "heic", "heim", "heis", "heix", "hevc", "hevm", "hevs", "hevx",
  "jpeg", "jpgs", "mif1", "mif2", "msf1", "pred", "tmap", "vvic", "vvis",
  // AVIF
  "avif", "avio", "avis", "MA1A", "MA1B",
  // MIAF
  "MiAB", "MiAC", "miaf", "MiAn", "MiBu", "MiCm", "MiHA", "MiHB", "MiHE", "MiPr",
  // J2KHEIF
  "j2ki", "j2ks", "j2is"
]);
export const ISO_MEDIA_BRANDS = new Set([
  // ISO
  "avc1", "comp", "iso2", "iso3", "iso4", "iso5", "iso6", "iso7", "iso8", "iso9", "isoa", "isob", "isoc", "isod", "isom",
  "mp71", "relo", "saie", "unif",
  // MP4v2, QT, iTunes
  "mp41", "mp42", "qt  ", "M4A ", "M4B ", "M4P ", "M4V ",
  // 3GPP, 3GPP-DASH, 3GPP-TVP, 3GPP-VR, 3GPP2
  "3ge6", "3ge7", "3ge9", "3gf9", "3gg6", "3gg9", "3gh9", "3gm9", "3gp4", "3gp5", "3gp6", "3gp7", "3gp8", "3gp9",
  "3gr6", "3gr9", "3gs6", "3gs9", "3gt8", "3gt9", "3gmA", "3gtv", "3gvr", "3vra", "3vrb", "3vrm", "3g2a",
  // DASH
  "dash", "dsms", "emsg", "lmsg", "msdh", "msix", "risx", "sims", "sisx", "ssss",
  // CMAF
  "caaa", "caac", "cama", "camc", "casu", "ccea", "cevb", "cevm", "cfhd", "cfsd", "chd1", "chd2", "chdf", "chh1", "chhd",
  "cint", "clg1", "clg2", "clv1", "cmf2", "cmfc", "cmff", "cmfl", "cmfr", "cmfs", "cmh1", "cmh2", "cmhm", "cmhs", "csh1",
  "cud1", "cud2", "cud8", "cud9", "cvvc", "cwvt", "im1i", "im1t", "im2i", "im2t"
]);

// "heif-image", "iso-media" or null, from the brands of the file's ftyp box.
function isoMediaKind(bytes) {
  const brands = ftypBrands(bytes);
  if (brands === null) return null;
  if (brands.some((brand) => ISO_IMAGE_BRANDS.has(brand))) return "heif-image";
  if (brands.some((brand) => ISO_MEDIA_BRANDS.has(brand))) return "iso-media";
  return null;
}

// CA FE BA BE: a Java class file when the next four bytes, its minor and
// major versions, read 45 or more as one big-endian number; else a macOS
// universal program, whose next four bytes count its programs.
function javaOrUniversal(bytes) {
  if (bytes.length < 8) return "mac-program";
  const second = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, false);
  return second >= 45 ? "java-class" : "mac-program";
}

// "BM" with bfReserved1 and bfReserved2, bytes 6 to 9, all zero.
function isBmp(bytes) {
  return startsWith(bytes, [0x42, 0x4d]) && bytes.length >= 10 && bytes[6] === 0 && bytes[7] === 0 && bytes[8] === 0 && bytes[9] === 0;
}

// ustar's magic at offset 257: "ustar" (POSIX writes a NUL after it).
function isTar(bytes) {
  return startsWith(bytes, ascii("ustar"), 257);
}

// The EBML header, then the DocType id (0x42 0x82) followed within a few
// bytes by the type's name, all inside the first 38 bytes.
function ebmlDocTypeIs(bytes, name) {
  if (!startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return false;
  const nameBytes = ascii(name);
  const limit = Math.min(bytes.length, 38);
  for (let index = 4; index + 1 < limit; index += 1) {
    if (bytes[index] === 0x42 && bytes[index + 1] === 0x82) {
      for (let at = index + 2; at + nameBytes.length <= limit && at <= index + 6; at += 1) {
        if (startsWith(bytes, nameBytes, at)) return true;
      }
    }
  }
  return false;
}

// MP3 without an ID3 tag, as Mozilla's mp3sniff.c reads it: a Layer III
// frame header at 0 ("is_mp3"), its frame's size ("mp3_framesize"), and
// another header exactly one frame later.
const MPEG1_BITRATES = [0, 32000, 40000, 48000, 56000, 64000, 80000, 96000, 112000, 128000, 160000, 192000, 224000, 256000, 320000, 0];
const MPEG2_BITRATES = [0, 8000, 16000, 24000, 32000, 40000, 48000, 56000, 64000, 80000, 96000, 112000, 128000, 144000, 160000, 0];
const SAMPLE_RATES = [44100, 48000, 32000, 0];

function isMp3Header(bytes, at) {
  if (bytes.length - at < 4) return false;
  if (bytes[at] !== 0xff || (bytes[at + 1] & 0xe0) !== 0xe0) return false;
  if ((bytes[at + 1] & 0x06) >> 1 === 0) return false;
  if ((bytes[at + 2] & 0xf0) >> 4 === 15) return false;
  if ((bytes[at + 2] & 0x0c) >> 2 === 3) return false;
  return 4 - ((bytes[at + 1] & 0x06) >> 1) === 3;
}

function mp3FrameSize(bytes, at) {
  const version = (bytes[at + 1] & 0x18) >> 3;
  const bitrate = (version & 1 ? MPEG1_BITRATES : MPEG2_BITRATES)[(bytes[at + 2] & 0xf0) >> 4];
  let frequency = SAMPLE_RATES[(bytes[at + 2] & 0x0c) >> 2];
  if (version === 2) frequency >>= 1;
  else if (version === 0) frequency >>= 2;
  const scale = (version & 1) === 0 ? 72 : 144;
  return Math.trunc((bitrate * scale) / frequency) + ((bytes[at + 2] & 0x02) >> 1);
}

function isUntaggedMp3(bytes) {
  if (!isMp3Header(bytes, 0)) return false;
  const skip = mp3FrameSize(bytes, 0);
  if (skip < 4 || skip + 4 >= bytes.length) return false;
  return isMp3Header(bytes, skip);
}

// MIME Sniffing §7.1's text rows. A whitespace byte is 0x09, 0x0A, 0x0C,
// 0x0D or 0x20; a tag-terminating byte, 0x20 or 0x3E. Letters match in
// either case (the table's DF mask bytes).
const WHITESPACE = new Set([0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const TAG_TERMINATING = new Set([0x20, 0x3e]);
const HTML_TAGS = ["<!DOCTYPE HTML", "<HTML", "<HEAD", "<SCRIPT", "<IFRAME", "<H1", "<DIV", "<FONT", "<TABLE", "<A", "<STYLE", "<TITLE", "<B", "<BODY", "<BR", "<P", "<!--"];

function isLetter(code) {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

function matchesAt(bytes, at, text) {
  if (bytes.length < at + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    const expected = text.charCodeAt(index);
    const actual = bytes[at + index];
    if (isLetter(expected) ? (actual & 0xdf) !== (expected & 0xdf) : actual !== expected) return false;
  }
  return true;
}

// A binary data byte: 0x00 to 0x08, 0x0B, 0x0E to 0x1A, 0x1C to 0x1F.
function isBinaryDataByte(byte) {
  return byte <= 0x08 || byte === 0x0b || (byte >= 0x0e && byte <= 0x1a) || (byte >= 0x1c && byte <= 0x1f);
}

// "html", "xml", "text" or null, for what no binary start matched.
function textKind(bytes) {
  if (bytes.length === 0) return null;
  let start = 0;
  while (start < bytes.length && WHITESPACE.has(bytes[start])) start += 1;
  for (const tag of HTML_TAGS) {
    if (matchesAt(bytes, start, tag) && TAG_TERMINATING.has(bytes[start + tag.length])) return "html";
  }
  if (startsWith(bytes, ascii("<?xml"), start)) return "xml";
  if (startsWith(bytes, [0xfe, 0xff]) || startsWith(bytes, [0xff, 0xfe]) || startsWith(bytes, [0xef, 0xbb, 0xbf])) return "text";
  return bytes.some(isBinaryDataByte) ? null : "text";
}

// The kind a file's start shows, or null. `head` is the file's first bytes
// (up to HEAD_BYTES); `peSignature` the 4 bytes at peSignatureOffset(head),
// when the reader could read them, else null; `isoIdentifier` the 5 bytes
// at ISO_IDENTIFIER_OFFSET, when the file is that long, else null.
export function kindOf(head, peSignature = null, isoIdentifier = null) {
  if (!(head instanceof Uint8Array)) return null;
  if (peSignatureOffset(head) !== null) {
    // "MZ" with no "PE\0\0" where the header says isn't a Windows program;
    // it's matched against the rest of the table like any other start.
    if (peSignature instanceof Uint8Array && startsWith(peSignature, PE_SIGNATURE)) return "windows-program";
  }
  if (isoIdentifier instanceof Uint8Array && startsWith(isoIdentifier, ISO_IDENTIFIER)) return "iso-image";
  // An ftyp box before the table (decision 0047 §4.3a): its first four
  // bytes are its size, and a box of 256 or 512 bytes starts as a Windows
  // icon or cursor does. A box needs "ftyp" at 4 and a size inside the
  // bytes read, which none of the table's other starts can give.
  if (isMp4(head)) return "mp4";
  const isoKind = isoMediaKind(head);
  if (isoKind !== null) return isoKind;
  if (startsWith(head, [0xca, 0xfe, 0xba, 0xbe])) return javaOrUniversal(head);
  for (const { pattern, kind } of PATTERNS) {
    if (startsWith(head, pattern)) return kind;
  }
  if (isBmp(head)) return "bmp";
  if (isTar(head)) return "tar";
  if (ebmlDocTypeIs(head, "webm")) return "webm";
  if (ebmlDocTypeIs(head, "matroska")) return "matroska";
  if (isUntaggedMp3(head)) return "mp3";
  // Text last (decision 0048 §3.3): a script by its "#!" line, then
  // MIME Sniffing's HTML, XML and text rules.
  if (startsWith(head, [0x23, 0x21])) return "script";
  return textKind(head);
}
