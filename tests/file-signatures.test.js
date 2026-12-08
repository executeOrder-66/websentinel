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
    // Decision 0048 §6c: a compound file is named, in no category, so it's
    // never a finding.
    if (id === "compound-file") assert.equal(kind.category, null);
    else assert.ok(categories.has(kind.category), id);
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
  // Text that starts with "MZ" is just text (decision 0048 §3.3).
  assert.equal(peSignatureOffset(ascii("MZ is how this note starts")), null);
  assert.equal(kindOf(ascii("MZ is how this note starts")), "text");
});

test("near-misses match nothing", () => {
  for (const head of [
    padded(bytes(0x4c, 0, 0, 0, 0x01, 0x14, 0x02, 0, 0, 0, 0, 0, 0xc0, 0, 0, 0, 0, 0, 0, 0x47)),
    padded(bytes(0x7f, 0x45, 0x4c)),
    bytes(),
    // An ftyp box naming only brands of no listed specification.
    ftyp(["abcd", "XAVC"])
  ]) {
    assert.equal(kindOf(head), null, [...head.subarray(0, 8)].join(" "));
  }
  // A PDF's start without its dash is no PDF; as all-ASCII bytes, it's text.
  assert.equal(kindOf(ascii("%PDF")), "text");
  assert.equal(kindOf(ascii("%PDF 1.7")), "text");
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

// Decision 0048 §3.2 to §3.4 (flag F37). The starts below are the first
// bytes of files made on this Mac for F37 (macOS 26.6.2, Homebrew ffmpeg,
// hdiutil, pkgbuild, bsdtar 3.7.4, javac, textutil), written out as hex.
const hex = (text) => Uint8Array.from(text.match(/../g).map((pair) => parseInt(pair, 16)));
const measured = (text, length = 64) => padded(hex(text), length);

test("F37: kinds that run or install are recognised", () => {
  assert.equal(kindOf(measured("cafebabe00000041")), "java-class");
  assert.equal(kindOf(measured("cafebabe00000002")), "mac-program");
  // 44 is under every class file version; 45 is the first (JVMS §4.1).
  assert.equal(kindOf(measured("cafebabe0000002c")), "mac-program");
  assert.equal(kindOf(measured("cafebabe0000002d")), "java-class");
  assert.equal(kindOf(measured("78617221001c0001")), "macos-package");
  assert.equal(kindOf(measured(Buffer.from("vhdxfile").toString("hex"))), "vhdx-image");
  assert.equal(kindOf(measured("d0cf11e0a1b11ae1")), "compound-file");
  assert.equal(kindOf(ascii("#!/bin/sh\necho sample\n")), "script");
  // ISO 9660: the 5 bytes at 32,769, which the reader passes in.
  assert.equal(kindOf(bytes(0, 0, 0, 0), null, ascii("CD001")), "iso-image");
  assert.equal(kindOf(bytes(0, 0, 0, 0), null, ascii("CD002")), null);
});

test("F37: everyday kinds are recognised from their measured starts", () => {
  const cases = [
    ["526172211a070100", "rar"],
    ["377abcaf271c0003e648c169", "7z"],
    ["425a683931415926535915c3", "bzip2"],
    ["fd377a585a000004e6d6b446", "xz"],
    ["28b52ffd0058cd040032481a", "zstd"],
    ["504b0506000000000000000000000000", "zip-empty"],
    ["664c61430000002208000800", "flac"],
    ["636166660001000064657363", "caf"],
    ["464c56010500000009000000", "flv"],
    ["49492a003b0300002dfe0000", "tiff"],
    ["4d4d002a00000008", "tiff"],
    ["384250530001000000000000", "psd"]
  ];
  for (const [start, kind] of cases) assert.equal(kindOf(measured(start)), kind, start);
  // A Matroska file's EBML header, its DocType at byte 24.
  const mkv = measured("1a45dfa3a34286810142f7810142f2810442f381084282886d6174726f736b614287810442858102");
  assert.equal(kindOf(mkv), "matroska");
  // A tar archive: "ustar" and NUL at 257.
  const tar = new Uint8Array(512);
  tar.set(ascii("folder/"), 0);
  tar.set(ascii("ustar\u000000"), 257);
  assert.equal(kindOf(tar), "tar");
});

test("F37: a text that starts like a binary format isn't one", () => {
  // CAF needs its version after 'caff'; FLV its version byte; BMP its zero bytes.
  assert.equal(kindOf(ascii("caffeine notes: none today.")), "text");
  assert.equal(kindOf(ascii("FLV notes")), "text");
  assert.equal(kindOf(ascii("BMW owners note: a text file that happens to start with BM.")), "text");
  assert.equal(kindOf(measured("424d3a0300000000000036000000")), "bmp");
});

// MP3 frames as Mozilla's mp3sniff.c reads them (decision 0048's build
// notes): a header, then another exactly one frame later.
function mp3Frames(header, frameSize) {
  const out = new Uint8Array(frameSize * 3);
  for (let at = 0; at + 4 <= out.length; at += frameSize) out.set(hex(header), at);
  return out;
}

test("F37: an MP3 without an ID3 tag, at the frame sizes measured on five real files", () => {
  // The first four bytes and frame size of each file made here.
  for (const [header, size] of [["fffb90c4", 417], ["fffbb4c4", 576], ["fff340c4", 104], ["fff338c4", 108], ["ffe320c4", 104]]) {
    assert.equal(kindOf(mp3Frames(header, size)), "mp3", header);
    // The next header one byte later than the frame size says: not MP3.
    assert.notEqual(kindOf(mp3Frames(header, size + 1)), "mp3", `${header} shifted`);
  }
  // The frame sync needs both: 0xFF, then the top three bits of the next
  // byte. MIME Sniffing's text accepts either; Firefox's mp3sniff.c, both.
  assert.notEqual(kindOf(mp3Frames("fefb90c4", 417)), "mp3");
  assert.notEqual(kindOf(mp3Frames("ff1b90c4", 417)), "mp3");
  // AAC's ADTS header (layer bits 00) and AC-3 aren't MP3.
  assert.notEqual(kindOf(measured("fff15c403fbffcdc004c6176")), "mp3");
  assert.notEqual(kindOf(measured("0b775c2e8c402f842bf1cefa")), "mp3");
});

test("F37: HTML, XML and text, by MIME Sniffing's rules, and only when nothing else matched", () => {
  assert.equal(kindOf(ascii("<!DOCTYPE html>\n<html>")), "html");
  assert.equal(kindOf(ascii("  \n\t<HTML lang=en>")), "html");
  assert.equal(kindOf(ascii("<p>hello</p>")), "html");
  assert.equal(kindOf(ascii("<!-- note -->")), "html");
  assert.equal(kindOf(ascii("<a href=x>")), "html");
  // "<abbr" isn't "<a" followed by a space or ">".
  assert.equal(kindOf(ascii("<abbr>x</abbr>")), "text");
  assert.equal(kindOf(ascii("<?xml version=\"1.0\"?>\n<x/>")), "xml");
  assert.equal(kindOf(ascii("name,size\nsample,1\n")), "text");
  assert.equal(kindOf(hex("efbbbf57656253656e74696e656c")), "text");
  assert.equal(kindOf(hex("fffe5700650062")), "text");
  // A binary data byte means it isn't text.
  assert.equal(kindOf(hex("57656201")), null);
  // A PDF is a PDF, though its first line is ASCII.
  assert.equal(kindOf(ascii("%PDF-1.7\n%comment\n")), "pdf");
});

// Decision 0049 §3.2, §3.3: disk images known by their end, and media from
// Chromium's checks. Starts below are F37's samples' bytes.
function tailOf(...parts) {
  const tail = new Uint8Array(512);
  let at = 0;
  for (const part of parts) {
    tail.set(part, at);
    at += part.length;
  }
  return tail;
}

test("F37: a macOS disk image's koly trailer, checked before the start", () => {
  const koly = tailOf(ascii("koly"), hex("00000004"), hex("00000200"));
  assert.equal(kindOf(measured("78016360"), null, null, koly), "dmg-image");
  // A bzip2- or xz-compressed image starts like those files.
  assert.equal(kindOf(measured("425a6831"), null, null, koly), "dmg-image");
  assert.equal(kindOf(measured("fd377a585a00"), null, null, koly), "dmg-image");
  assert.equal(fileKind("dmg-image").end, true);
  // "koly" without 512 at offset 8, or no trailer: not a DMG.
  assert.equal(kindOf(measured("78016360"), null, null, tailOf(ascii("koly"), hex("00000004"), hex("00000100"))), null);
  assert.equal(kindOf(measured("425a6831"), null, null, tailOf(ascii("EFI PART"))), "bzip2");
});

test("F37: a VHD, by its footer at the end or its copy at the start", () => {
  assert.equal(kindOf(measured(Buffer.from("conectix").toString("hex"))), "vhd-image");
  assert.equal(kindOf(measured("33c08ed0"), null, null, tailOf(ascii("conectix"))), "vhd-footer");
  // A 511-byte footer: "conectix" one byte into the last 512.
  assert.equal(kindOf(measured("33c08ed0"), null, null, tailOf(hex("00"), ascii("conectix"))), "vhd-footer");
  assert.equal(fileKind("vhd-footer").end, true);
  assert.equal(fileKind("vhd-image").end, undefined);
});

test("F37: Windows Media, MPEG streams, JPEG 2000 and cpio", () => {
  assert.equal(kindOf(measured("3026b2758e66cf11a6d900aa0062ce6c")), "asf");
  assert.equal(kindOf(measured("000001ba2100010001a19d15")), "mpeg-ps");
  assert.equal(kindOf(measured("000001ba44")), "mpeg-ps");
  assert.equal(kindOf(measured("000001ba00")), null);
  assert.equal(kindOf(measured("0000000c6a5020200d0a870a")), "jp2");
  assert.equal(kindOf(ascii("070707777777000001")), "cpio");
  // A transport stream: 0x47 at every packet, of 188 bytes or (after a
  // 4-byte header) 192.
  const ts = new Uint8Array(4096);
  for (let at = 0; at < ts.length; at += 188) ts[at] = 0x47;
  assert.equal(kindOf(ts), "mpeg-ts");
  const m2ts = new Uint8Array(4096);
  for (let at = 4; at < m2ts.length; at += 192) m2ts[at] = 0x47;
  assert.equal(kindOf(m2ts), "mpeg-ts");
  const broken = ts.slice();
  broken[188 * 3] = 0;
  assert.equal(kindOf(broken), null);
  // At least 5 packets: 4 aren't enough.
  assert.equal(kindOf(ts.subarray(0, 188 * 4)), null);
  assert.equal(kindOf(ts.subarray(0, 188 * 5)), "mpeg-ts");
});

test("F37: AAC in ADTS, walked frame by frame, and AC-3 and E-AC-3 by their first frame", () => {
  // F37's AAC sample's header: a frame of 509 bytes.
  const aac = new Uint8Array(4096);
  for (let at = 0; at + 7 <= aac.length; at += 509) aac.set(hex("fff15c403fbffc"), at);
  assert.equal(kindOf(aac), "aac");
  // A frame whose next one isn't where its length says.
  const off = aac.slice();
  off[509] = 0;
  assert.notEqual(kindOf(off), "aac");
  // Layer bits not 0, or sampling index 15: no.
  assert.notEqual(kindOf(measured("fff35c403fbffc")), "aac");
  assert.notEqual(kindOf(measured("fff17c403fbffc")), "aac");
  assert.equal(kindOf(measured("0b775c2e8c402f842bf1cefa")), "ac3");
  // E-AC-3: strmtyp 0, a 1,024-byte frame, bsid 16.
  assert.equal(kindOf(measured("0b7701ff3f80")), "ac3");
  // bsid 10 is neither.
  assert.equal(kindOf(measured("0b775c2e8c50")), null);
});
