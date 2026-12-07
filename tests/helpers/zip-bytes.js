// Test helper: ZIP files built byte by byte, from PKWARE's APPNOTE.TXT
// 6.3.10, for the file check's reader (decision 0047 §7). Each entry is
// written as a local header, its data, and a central directory header; then
// the end record, with ZIP64's record and locator when asked. Entries are
// stored (method 0) or deflated (method 8, with Node's zlib). Nothing here is
// a real program: entries hold short text.

import { deflateRawSync } from "node:zlib";

const encoder = new TextEncoder();

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

class Writer {
  constructor() {
    this.parts = [];
    this.length = 0;
  }
  bytes(bytes) {
    this.parts.push(bytes);
    this.length += bytes.length;
  }
  u16(value) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, value, true);
    this.bytes(b);
  }
  u32(value) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, value >>> 0, true);
    this.bytes(b);
  }
  u64(value) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigUint64(0, BigInt(value), true);
    this.bytes(b);
  }
  done() {
    const out = new Uint8Array(this.length);
    let at = 0;
    for (const part of this.parts) {
      out.set(part, at);
      at += part.length;
    }
    return out;
  }
}

const asBytes = (data) => (typeof data === "string" ? encoder.encode(data) : data);

// entries: [{ name, data = "", method = 0 | 8, encrypted, aes, utf8, flags,
// nameBytes, rawMethod }]. rawMethod writes that method number as it is,
// with no flag added (method 99 without bit 0, for one). options: { comment, zip64, centralFlag13 (on the first local
// header), entryCount (overrides the stated count), directorySizeDelta }.
export function zipBytes(entries, options = {}) {
  const writer = new Writer();
  const central = [];

  for (const entry of entries) {
    const nameBytes = entry.nameBytes ?? encoder.encode(entry.name);
    const raw = asBytes(entry.data ?? "");
    const method = entry.rawMethod ?? (entry.aes ? 99 : entry.method ?? 0);
    const stored = (entry.method ?? 0) === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    let flags = entry.flags ?? 0;
    if (entry.encrypted || entry.aes) flags |= 0x0001;
    if (entry.utf8) flags |= 0x0800;
    const localFlags = options.centralFlag13 && central.length === 0 ? flags | 0x2000 : flags;
    const offset = writer.length;

    writer.u32(0x04034b50);
    writer.u16(20);
    writer.u16(localFlags);
    writer.u16(method);
    writer.u16(0);
    writer.u16(0);
    writer.u32(crc32(raw));
    writer.u32(stored.length);
    writer.u32(raw.length);
    writer.u16(nameBytes.length);
    writer.u16(0);
    writer.bytes(nameBytes);
    writer.bytes(stored);

    central.push({ nameBytes, flags, method, crc: crc32(raw), compressed: stored.length, size: raw.length, offset });
  }

  const directoryOffset = writer.length;
  for (const entry of central) {
    writer.u32(0x02014b50);
    writer.u16(20);
    writer.u16(20);
    writer.u16(entry.flags);
    writer.u16(entry.method);
    writer.u16(0);
    writer.u16(0);
    writer.u32(entry.crc);
    writer.u32(entry.compressed);
    writer.u32(entry.size);
    writer.u16(entry.nameBytes.length);
    writer.u16(0);
    writer.u16(0);
    writer.u16(0);
    writer.u16(0);
    writer.u32(0);
    writer.u32(entry.offset);
    writer.bytes(entry.nameBytes);
  }
  const directorySize = writer.length - directoryOffset + (options.directorySizeDelta ?? 0);
  const count = options.entryCount ?? central.length;

  if (options.zip64) {
    const recordOffset = writer.length;
    writer.u32(0x06064b50);
    writer.u64(44);
    writer.u16(45);
    writer.u16(45);
    writer.u32(0);
    writer.u32(0);
    writer.u64(count);
    writer.u64(count);
    writer.u64(directorySize);
    writer.u64(directoryOffset);
    writer.u32(0x07064b50);
    writer.u32(0);
    writer.u64(recordOffset);
    writer.u32(1);
  }

  const comment = asBytes(options.comment ?? "");
  writer.u32(0x06054b50);
  writer.u16(0);
  writer.u16(0);
  writer.u16(options.zip64 ? 0xffff : count);
  writer.u16(options.zip64 ? 0xffff : count);
  writer.u32(options.zip64 ? 0xffffffff : directorySize);
  writer.u32(options.zip64 ? 0xffffffff : directoryOffset);
  writer.u16(comment.length);
  writer.bytes(comment);
  return writer.done();
}

// A File holding these bytes, as the page gets from the chooser or a drop.
export function fileOf(bytes, name) {
  return new File([bytes], name);
}

// An Office package's Content Types stream, with or without the VBA
// Project part's content type ([MS-OFFMACRO2]).
export function contentTypesXml({ macros }) {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    (macros ? '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>' : "") +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/>' +
    "</Types>"
  );
}

// The first bytes of a Windows program as the reader checks them: "MZ", the
// offset at 0x3C, and "PE\0\0" there. No code follows.
export function windowsProgramStart(peOffset = 0x80, length = peOffset + 64) {
  const bytes = new Uint8Array(length);
  bytes[0] = 0x4d;
  bytes[1] = 0x5a;
  new DataView(bytes.buffer).setUint32(0x3c, peOffset, true);
  bytes.set([0x50, 0x45, 0x00, 0x00], peOffset);
  return bytes;
}
