// How a file starts, matched against fixed byte patterns (decision 0047
// §4.3). Observation only: it returns which known start a file has, as an
// id of detection/file-kinds.js, or null. It decides nothing about the
// file. Pure: it reads only the bytes it's given.
//
// Sources, read 2026-12-02:
//   - Windows programs: Microsoft's "PE Format": "At location 0x3c, the stub
//     has the file offset to the PE signature", which is "PE\0\0". The
//     MS-DOS header's first two bytes, "MZ", are from Microsoft Learn's
//     archived MSDN Magazine article (Pietrek, February 2002): "e_magic ...
//     needs to be set to the value 0x5A4D". Both are required here, so a
//     text that happens to start with "MZ" isn't a program.
//   - Linux programs: elf(5), the first four bytes of e_ident.
//   - macOS programs: xnu's mach-o/loader.h (MH_MAGIC, MH_CIGAM, MH_MAGIC_64,
//     MH_CIGAM_64) and mach-o/fat.h (FAT_MAGIC, FAT_CIGAM). Whether
//     0xcafebabe is also how a Java class file starts wasn't read; either
//     way it's a program.
//   - Windows shortcuts: [MS-SHLLINK] ShellLinkHeader: "HeaderSize ... MUST
//     be 0x0000004C" and "LinkCLSID ... MUST be
//     00021401-0000-0000-C000-000000000046", its bytes laid out as [MS-DTYP]
//     §2.3.4.2's GUID packet (Data1 to Data3 little-endian).
//   - Everything else: the WHATWG MIME Sniffing Standard (19 October 2026):
//     §6.1 (images), §6.2 (audio and video, with §6.2.1's MP4 steps and
//     §6.2.2's WebM check), §6.4 (archives) and §7.1 (PDF, PostScript). Its
//     WebM steps were read only in outline, so the check here is simpler:
//     the EBML header, then the DocType id and "webm" in the first 38 bytes.
//   - The MP4 family beyond MIME Sniffing's rule (decision 0047 §4.3a, flag
//     F36): the MP4 Registration Authority's list of brands
//     (mp4ra.org/registered-types/brands, 291 entries, last updated November
//     20, 2026; read 2026-12-07), each with the specification that
//     registers it (mp4ra.org/references). See ISO_MEDIA_BRANDS below.

// How many bytes the reader takes from the start of a file.
export const HEAD_BYTES = 4096;

// [pattern, mask or null, kind]. A null byte in a pattern matches anything
// (the standard's mask byte 00).
const PATTERNS = [
  [[0x7f, 0x45, 0x4c, 0x46], "linux-program"],
  [[0xfe, 0xed, 0xfa, 0xce], "mac-program"],
  [[0xfe, 0xed, 0xfa, 0xcf], "mac-program"],
  [[0xce, 0xfa, 0xed, 0xfe], "mac-program"],
  [[0xcf, 0xfa, 0xed, 0xfe], "mac-program"],
  [[0xca, 0xfe, 0xba, 0xbe], "mac-program"],
  [[0xbe, 0xba, 0xfe, 0xca], "mac-program"],
  [[0x4c, 0x00, 0x00, 0x00, 0x01, 0x14, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46], "windows-shortcut"],
  [[0x25, 0x50, 0x44, 0x46, 0x2d], "pdf"],
  [[0x25, 0x21, 0x50, 0x53, 0x2d, 0x41, 0x64, 0x6f, 0x62, 0x65, 0x2d], "postscript"],
  [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "png"],
  [[0xff, 0xd8, 0xff], "jpeg"],
  [[0x47, 0x49, 0x46, 0x38, 0x37, 0x61], "gif"],
  [[0x47, 0x49, 0x46, 0x38, 0x39, 0x61], "gif"],
  [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50], "webp"],
  [[0x00, 0x00, 0x01, 0x00], "ico"],
  [[0x00, 0x00, 0x02, 0x00], "ico"],
  [[0x42, 0x4d], "bmp"],
  [[0x46, 0x4f, 0x52, 0x4d, null, null, null, null, 0x41, 0x49, 0x46, 0x46], "aiff"],
  [[0x49, 0x44, 0x33], "mp3"],
  [[0x4f, 0x67, 0x67, 0x53, 0x00], "ogg"],
  [[0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06], "midi"],
  [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x41, 0x56, 0x49, 0x20], "avi"],
  [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x41, 0x56, 0x45], "wave"],
  [[0x50, 0x4b, 0x03, 0x04], "zip"],
  [[0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00], "rar"],
  [[0x1f, 0x8b, 0x08], "gzip"]
].map(([pattern, kind]) => Object.freeze({ pattern, kind }));

function startsWith(bytes, pattern, at = 0) {
  if (bytes.length < at + pattern.length) return false;
  return pattern.every((byte, index) => byte === null || bytes[at + index] === byte);
}

// Where a Windows program's "PE\0\0" should be: the 32-bit little-endian
// offset at 0x3C, when the file starts with "MZ" and has one. Else null.
export function peSignatureOffset(head) {
  if (!(head instanceof Uint8Array) || head.length < 0x40 || head[0] !== 0x4d || head[1] !== 0x5a) return null;
  return new DataView(head.buffer, head.byteOffset, head.byteLength).getUint32(0x3c, true);
}

const PE_SIGNATURE = [0x50, 0x45, 0x00, 0x00];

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

// The EBML header, then the DocType id (0x42 0x82) followed within a few
// bytes by "webm", all inside the first 38 bytes.
function isWebm(bytes) {
  if (!startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return false;
  const limit = Math.min(bytes.length, 38);
  for (let index = 4; index + 1 < limit; index += 1) {
    if (bytes[index] === 0x42 && bytes[index + 1] === 0x82) {
      for (let at = index + 2; at + 4 <= limit && at <= index + 6; at += 1) {
        if (startsWith(bytes, [0x77, 0x65, 0x62, 0x6d], at)) return true;
      }
    }
  }
  return false;
}

// The kind a file's start shows, or null. `head` is the file's first bytes
// (up to HEAD_BYTES); `peSignature` the 4 bytes at peSignatureOffset(head),
// when the reader could read them, else null.
export function kindOf(head, peSignature = null) {
  if (!(head instanceof Uint8Array)) return null;
  if (peSignatureOffset(head) !== null) {
    // "MZ" with no "PE\0\0" where the header says isn't a Windows program;
    // it's matched against the rest of the table like any other start.
    if (peSignature instanceof Uint8Array && startsWith(peSignature, PE_SIGNATURE)) return "windows-program";
  }
  // An ftyp box before the table (decision 0047 §4.3a): its first four
  // bytes are its size, and a box of 256 or 512 bytes starts as a Windows
  // icon or cursor does. A box needs "ftyp" at 4 and a size inside the
  // bytes read, which none of the table's other starts can give.
  if (isMp4(head)) return "mp4";
  const isoKind = isoMediaKind(head);
  if (isoKind !== null) return isoKind;
  for (const { pattern, kind } of PATTERNS) {
    if (startsWith(head, pattern)) return kind;
  }
  if (isWebm(head)) return "webm";
  return null;
}
