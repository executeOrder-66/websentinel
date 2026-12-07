// Tests for extension/file-check/file-signatures.js (decision 0047 §4.3):
// each start in the table, and the near-misses that must not match.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { kindOf, peSignatureOffset, ftypBrands, ISO_IMAGE_BRANDS, ISO_MEDIA_BRANDS, HEAD_BYTES } from "../extension/file-check/file-signatures.js";
import { FILE_KINDS, fileKind } from "../extension/detection/file-kinds.js";
import { RISKY_CATEGORIES, PROMISE_CATEGORIES } from "../extension/detection/file-types.js";
import { windowsProgramStart } from "./helpers/zip-bytes.js";

const bytes = (...values) => new Uint8Array(values);
const ascii = (text) => new TextEncoder().encode(text);
const padded = (start, length = 64) => {
  const out = new Uint8Array(Math.max(length, start.length));
  out.set(start);
  return out;
};

test("every kind is in the file kinds' table, in one of its categories", () => {
  const categories = new Set([...RISKY_CATEGORIES, ...PROMISE_CATEGORIES]);
  for (const [id, kind] of Object.entries(FILE_KINDS)) {
    assert.ok(categories.has(kind.category), id);
    assert.match(kind.words, /^an? /, id);
  }
  assert.equal(fileKind("constructor"), null);
  assert.equal(fileKind(undefined), null);
  assert.equal(HEAD_BYTES, 4096);
});

test("each start in the table gives its kind", () => {
  const ftyp = padded(bytes(0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 1, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31), 24);
  const cases = [
    [padded(bytes(0x7f, 0x45, 0x4c, 0x46, 2, 1, 1)), "linux-program"],
    [padded(bytes(0xfe, 0xed, 0xfa, 0xce)), "mac-program"],
    [padded(bytes(0xcf, 0xfa, 0xed, 0xfe)), "mac-program"],
    [padded(bytes(0xca, 0xfe, 0xba, 0xbe)), "mac-program"],
    [padded(bytes(0x4c, 0, 0, 0, 0x01, 0x14, 0x02, 0, 0, 0, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0x46)), "windows-shortcut"],
    [ascii("%PDF-1.7\n"), "pdf"],
    [ascii("%!PS-Adobe-3.0\n"), "postscript"],
    [padded(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "png"],
    [padded(bytes(0xff, 0xd8, 0xff, 0xe0)), "jpeg"],
    [ascii("GIF89a......"), "gif"],
    [ascii("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "), "webp"],
    [ascii("RIFF\u0000\u0000\u0000\u0000WAVEfmt "), "wave"],
    [ascii("RIFF\u0000\u0000\u0000\u0000AVI LIST"), "avi"],
    [ascii("ID3\u0004\u0000"), "mp3"],
    [ascii("OggS\u0000\u0002"), "ogg"],
    [padded(bytes(0x50, 0x4b, 0x03, 0x04)), "zip"],
    [padded(bytes(0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00)), "rar"],
    [padded(bytes(0x1f, 0x8b, 0x08)), "gzip"],
    [ftyp, "mp4"],
    [padded(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d)), "webm"]
  ];
  for (const [head, kind] of cases) assert.equal(kindOf(head), kind, kind);
});

test("a Windows program needs both MZ and PE\\0\\0 where 0x3C says", () => {
  const start = windowsProgramStart(0x80);
  assert.equal(peSignatureOffset(start), 0x80);
  assert.equal(kindOf(start, start.subarray(0x80, 0x84)), "windows-program");
  // MZ with no PE signature read, or the wrong one: not a program.
  assert.equal(kindOf(start, null), null);
  assert.equal(kindOf(start, bytes(0x50, 0x45, 0x00, 0x01)), null);
  // Text that starts with "MZ" is just text.
  assert.equal(peSignatureOffset(ascii("MZ is how this note starts")), null);
  assert.equal(kindOf(ascii("MZ is how this note starts")), null);
});

test("near-misses match nothing", () => {
  for (const head of [
    ascii("%PDF"),
    ascii("%PDF 1.7"),
    padded(bytes(0x4c, 0, 0, 0, 0x01, 0x14, 0x02, 0, 0, 0, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0x47)),
    padded(bytes(0x7f, 0x45, 0x4c)),
    bytes(),
    ascii("PK\u0005\u0006"),
    // An ftyp box naming only brands of no listed specification.
    ftyp(["abcd", "XAVC"])
  ]) {
    assert.equal(kindOf(head), null, [...head.subarray(0, 8)].join(" "));
  }
  assert.equal(kindOf("not bytes"), null);
});

// An ftyp box: its size, "ftyp", the major brand, a minor version, then
// the compatible brands, and `after` bytes (another box's start).
function ftyp([major, ...compatible], { size, after = [] } = {}) {
  const boxSize = size ?? 16 + 4 * compatible.length;
  const out = new Uint8Array(Math.max(boxSize, 16 + 4 * compatible.length) + after.length + 64);
  const view = new DataView(out.buffer);
  view.setUint32(0, boxSize, false);
  out.set(ascii("ftyp"), 4);
  out.set(ascii(major), 8);
  view.setUint32(12, 0x200, false);
  compatible.forEach((brand, index) => out.set(ascii(brand), 16 + 4 * index));
  out.set(after, Math.max(boxSize, 16 + 4 * compatible.length));
  return out;
}

// Decision 0047 §4.3a, flag F36: the maintainer's 276 MB video began
// 00000018 "ftyp" "isom" 00000200 "isom" "iso2", then a "moov" box, and
// MIME Sniffing's MP4 rule, which needs "mp4", didn't recognise it.
test("F36: a box naming the MP4 family's base-format brands is a video or audio file", () => {
  const video = ftyp(["isom", "isom", "iso2"], { after: [0x00, 0x19, 0xc8, 0x18, 0x6d, 0x6f, 0x6f, 0x76] });
  assert.deepEqual(ftypBrands(video), ["isom", "isom", "iso2"]);
  assert.equal(kindOf(video), "iso-media");
  assert.deepEqual(fileKind("iso-media"), { category: "media", words: "a video or audio file in the MP4 family" });
  for (const brands of [["qt  ", "qt  "], ["M4A ", "M4A "], ["3gp5", "3gp5", "isom"], ["dash", "iso6"], ["XAVC", "XAVC", "iso2"]]) {
    assert.equal(kindOf(ftyp(brands)), "iso-media", brands.join(","));
  }
  // MIME Sniffing's own rule still answers first: a brand starting "mp4".
  assert.equal(kindOf(ftyp(["isom", "isom", "iso2", "avc1", "mp41"])), "mp4");
  assert.equal(kindOf(ftyp(["M4A ", "M4A ", "mp42", "isom"])), "mp4");
});

test("F36: a photo's box is an image, even when it names a base-format brand too", () => {
  assert.equal(kindOf(ftyp(["heic", "mif1", "MiHE", "MiPr", "miaf", "MiHB", "heic"])), "heif-image");
  assert.equal(kindOf(ftyp(["avif", "avif", "mif1", "miaf", "MA1B", "iso8"])), "heif-image");
  assert.equal(fileKind("heif-image").category, "image");
  for (const brand of ISO_IMAGE_BRANDS) assert.ok(!ISO_MEDIA_BRANDS.has(brand), brand);
  for (const brand of [...ISO_IMAGE_BRANDS, ...ISO_MEDIA_BRANDS]) assert.equal(brand.length, 4, JSON.stringify(brand));
});

test("F36: a box laid out wrong isn't read, and a 256-byte box isn't a Windows icon", () => {
  // A box of 256 bytes starts 00 00 01 00, as an icon does.
  const wide = ftyp(["isom", ...Array(60).fill("iso2")]);
  assert.equal(new DataView(wide.buffer).getUint32(0, false), 256);
  assert.equal(kindOf(wide), "iso-media");
  assert.equal(kindOf(padded(bytes(0x00, 0x00, 0x01, 0x00, 0x10, 0x10))), "ico");
  for (const [label, head] of [
    ["size not a multiple of 4", ftyp(["isom", "iso2"], { size: 22 })],
    ["size under 16", ftyp(["isom"], { size: 12 })],
    // The reader passes the first 4,096 bytes.
    ["size past the bytes read", ftyp(["isom", "iso2"], { size: 9000 }).subarray(0, HEAD_BYTES)],
    ["no ftyp", ascii("\u0000\u0000\u0000\u0018moovisom\u0000\u0000\u0002\u0000isomiso2")]
  ]) {
    assert.equal(ftypBrands(head), null, label);
    assert.equal(kindOf(head), null, label);
  }
});
