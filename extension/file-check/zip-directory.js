// A ZIP file's list of files, read from its central directory without
// unpacking anything (decision 0047 §4.2). Observation only. Every offset
// and length it reads is checked against the file, and anything that
// doesn't fit makes the list unreadable rather than guessed at.
//
// From PKWARE's APPNOTE.TXT 6.3.10 (read 2026-12-02):
//   - the end of central directory record, signature 0x06054b50: disk
//     numbers, entry counts, the directory's size and offset, and a comment
//     whose length is a 2-byte field, so it's at most 65,535 bytes (§4.3.16);
//   - each central directory header, signature 0x02014b50, 46 bytes before
//     its name, extra field and comment (§4.3.12);
//   - general purpose flag bit 0, "the file is encrypted", and bit 11, names
//     in UTF-8 (§4.4.4); compression method 99, "AE-x encryption marker"
//     (§4.4.5);
//   - ZIP64: the locator 0x07064b50 just before the end record, pointing to
//     the record 0x06064b50 with 8-byte counts, size and offset (§4.3.14,
//     §4.3.15), used when the end record's fields are all ones (§4.4.1.4);
//     the extra field 0x0001 with an entry's 8-byte sizes and offset
//     (§4.5.3);
//   - the local file header, signature 0x04034b50, 30 bytes before its name
//     and extra field (§4.3.7).
//
// The one thing it ever decompresses is an Office package's Content Types
// stream, capped (readContentTypes(), below).

export const ZIP_LIMITS = Object.freeze({
  // The end record (22 bytes) and the longest comment.
  tailBytes: 22 + 65535,
  directoryBytes: 16 * 1024 * 1024,
  entries: 100000,
  contentTypesCompressedBytes: 256 * 1024,
  contentTypesTextBytes: 1024 * 1024
});

const END_RECORD = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_END_RECORD = 0x06064b50;
const CENTRAL_HEADER = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;
const ZIP64_EXTRA = 0x0001;
const ALL_ONES_16 = 0xffff;
const ALL_ONES_32 = 0xffffffff;

// The Content Types stream's name: "The package contains a
// [Content_Types].xml part that allows you to determine the content type of
// all document parts in the package" (Microsoft Learn, "About the Open XML
// SDK"). Only an entry with exactly this name, at the top, is read.
export const CONTENT_TYPES_NAME = "[Content_Types].xml";
// [MS-OFFMACRO2] §2.1.1.2, §2.2.1.3, §2.3.1.2: the VBA Project part's
// content type.
export const MACRO_PROJECT_TYPE = "application/vnd.ms-office.vbaProject";

function view(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// An 8-byte length or offset as a Number, or null past 2^53 - 1.
function uint64(data, at) {
  const value = data.getBigUint64(at, true);
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;
}

// The end record in `tail`, the file's last bytes: the last signature whose
// comment ends exactly at the end of the file. Null when there's none.
export function findEndRecord(tail) {
  if (!(tail instanceof Uint8Array)) return null;
  const data = view(tail);
  for (let at = tail.length - 22; at >= 0; at -= 1) {
    if (data.getUint32(at, true) === END_RECORD && at + 22 + data.getUint16(at + 20, true) === tail.length) {
      return {
        at,
        disk: data.getUint16(at + 4, true),
        directoryDisk: data.getUint16(at + 6, true),
        entriesOnDisk: data.getUint16(at + 8, true),
        entries: data.getUint16(at + 10, true),
        directorySize: data.getUint32(at + 12, true),
        directoryOffset: data.getUint32(at + 16, true)
      };
    }
  }
  return null;
}

function needsZip64(record) {
  return (
    record.disk === ALL_ONES_16 ||
    record.directoryDisk === ALL_ONES_16 ||
    record.entriesOnDisk === ALL_ONES_16 ||
    record.entries === ALL_ONES_16 ||
    record.directorySize === ALL_ONES_32 ||
    record.directoryOffset === ALL_ONES_32
  );
}

// A name's bytes as text: UTF-8 when bit 11 says so, or when they're valid
// UTF-8 anyway (as many tools write them without the flag). Otherwise the
// spec's default is IBM code page 437, which TextDecoder doesn't offer, so
// a byte that isn't ASCII shows as U+FFFD.
function decodeName(bytes, utf8Flag) {
  if (utf8Flag) return new TextDecoder("utf-8").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

// The entry's 8-byte values from its ZIP64 extra field, for the 4-byte
// fields that are all ones, in the spec's order.
function zip64Values(extra, fields) {
  const data = view(extra);
  for (let at = 0; at + 4 <= extra.length; ) {
    const id = data.getUint16(at, true);
    const length = data.getUint16(at + 2, true);
    if (at + 4 + length > extra.length) return null;
    if (id === ZIP64_EXTRA) {
      const values = {};
      let field = at + 4;
      for (const name of ["uncompressedSize", "compressedSize", "localOffset"]) {
        if (fields[name] !== ALL_ONES_32) continue;
        if (field + 8 > at + 4 + length) return null;
        values[name] = uint64(data, field);
        field += 8;
      }
      return values;
    }
    at += 4 + length;
  }
  return null;
}

// Parses up to `maxEntries` headers from the directory's bytes. { entries,
// complete } where complete says every header fit; null when one is
// malformed inside the bytes that were read.
export function parseCentralDirectory(directory, maxEntries, { cut = false } = {}) {
  const data = view(directory);
  const entries = [];
  let at = 0;
  while (entries.length < maxEntries) {
    if (at === directory.length) return { entries, complete: true };
    if (at + 46 > directory.length) return cut ? { entries, complete: false } : null;
    if (data.getUint32(at, true) !== CENTRAL_HEADER) return null;
    const flags = data.getUint16(at + 8, true);
    const method = data.getUint16(at + 10, true);
    const nameLength = data.getUint16(at + 28, true);
    const extraLength = data.getUint16(at + 30, true);
    const commentLength = data.getUint16(at + 32, true);
    const end = at + 46 + nameLength + extraLength + commentLength;
    if (end > directory.length) return cut ? { entries, complete: false } : null;

    const fields = {
      compressedSize: data.getUint32(at + 20, true),
      uncompressedSize: data.getUint32(at + 24, true),
      localOffset: data.getUint32(at + 42, true)
    };
    const name = decodeName(directory.subarray(at + 46, at + 46 + nameLength), (flags & 0x0800) !== 0);
    const extra = directory.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength);
    const wide = Object.values(fields).some((value) => value === ALL_ONES_32) ? zip64Values(extra, fields) : {};

    entries.push({
      name,
      encrypted: (flags & 0x0001) !== 0 || method === 99,
      folder: name.endsWith("/"),
      method,
      compressedSize: wide?.compressedSize ?? (fields.compressedSize === ALL_ONES_32 ? null : fields.compressedSize),
      localOffset: wide?.localOffset ?? (fields.localOffset === ALL_ONES_32 ? null : fields.localOffset)
    });
    at = end;
  }
  return { entries, complete: at === directory.length };
}

// The ZIP's list of files. readRange(start, end) resolves with those bytes
// of the file; size is the file's size. Resolves with
//   { readable: false }, or
//   { readable: true, total, entries, entriesNotRead }
// where entries are the parsed headers, at most limits.entries of them.
export async function listZip(readRange, size, limits = ZIP_LIMITS) {
  const tailStart = Math.max(0, size - limits.tailBytes);
  const tail = await readRange(tailStart, size);
  const record = findEndRecord(tail);
  if (record === null) return { readable: false };

  const recordOffset = tailStart + record.at;
  let { disk, directoryDisk, entries: total, directorySize, directoryOffset } = record;
  let directoryLimit = recordOffset;

  if (needsZip64(record)) {
    if (recordOffset < 20) return { readable: false };
    const locator = view(await readRange(recordOffset - 20, recordOffset));
    if (locator.getUint32(0, true) !== ZIP64_LOCATOR) return { readable: false };
    const zip64Offset = uint64(locator, 8);
    if (zip64Offset === null || zip64Offset + 56 > recordOffset - 20) return { readable: false };
    const zip64 = view(await readRange(zip64Offset, zip64Offset + 56));
    if (zip64.getUint32(0, true) !== ZIP64_END_RECORD) return { readable: false };
    disk = zip64.getUint32(16, true);
    directoryDisk = zip64.getUint32(20, true);
    total = uint64(zip64, 32);
    directorySize = uint64(zip64, 40);
    directoryOffset = uint64(zip64, 48);
    directoryLimit = zip64Offset;
    if (total === null || directorySize === null || directoryOffset === null) return { readable: false };
  }

  // A part of a split archive: nothing here can be trusted.
  if (disk !== 0 || directoryDisk !== 0) return { readable: false };

  // Where the list is (decision 0049 §3.1). It's where the record says, when
  // it lies before the record and a central header is there. Otherwise, when
  // the list lies right before the record, as its size puts it, and a
  // central header is there, the archive starts that many bytes later than
  // the record says, after other data: `prefix` bytes, which every offset in
  // it moves by. Info-ZIP's unzip reads such a file the same way ("extra
  // bytes at beginning or within zipfile"). Anything else is unreadable.
  let start = directoryOffset;
  let prefix = 0;
  if (directorySize > 0) {
    const asStated = directoryOffset + directorySize <= directoryLimit && (await centralHeaderAt(readRange, directoryOffset, size));
    if (!asStated) {
      const actual = directoryLimit - directorySize;
      if (actual <= directoryOffset || !(await centralHeaderAt(readRange, actual, size))) return { readable: false };
      prefix = actual - directoryOffset;
      start = actual;
    }
  } else if (directoryOffset > directoryLimit) {
    return { readable: false };
  }

  const readBytes = Math.min(directorySize, limits.directoryBytes);
  const directory = await readRange(start, start + readBytes);
  if (directory.length !== readBytes) return { readable: false };
  const cut = readBytes < directorySize;
  const parsed = parseCentralDirectory(directory, Math.min(total, limits.entries), { cut });
  if (parsed === null) return { readable: false };
  // A list that ends before its stated count, with nothing cut off, isn't
  // what its end record says.
  if (!cut && parsed.entries.length < Math.min(total, limits.entries)) return { readable: false };

  const entries =
    prefix === 0 ? parsed.entries : parsed.entries.map((entry) => ({ ...entry, localOffset: entry.localOffset === null ? null : entry.localOffset + prefix }));
  return { readable: true, total, entries, entriesNotRead: Math.max(0, total - parsed.entries.length), prefix };
}

// Whether a central directory header's signature is at `at`.
async function centralHeaderAt(readRange, at, size) {
  if (at < 0 || at + 4 > size) return false;
  const bytes = await readRange(at, at + 4);
  return bytes.length === 4 && view(bytes).getUint32(0, true) === CENTRAL_HEADER;
}

// Whether the local header's flag bit 13 is set: "Set when encrypting the
// Central Directory to indicate selected data values in the Local Header
// are masked" (APPNOTE §4.4.4). The names are then hidden. `head` is the
// file's first bytes, which start with the first local header.
export function namesHidden(head) {
  if (!(head instanceof Uint8Array) || head.length < 8) return false;
  const data = view(head);
  return data.getUint32(0, true) === LOCAL_HEADER && (data.getUint16(6, true) & 0x2000) !== 0;
}

// Up to `limit` bytes of a stream, and whether it had more.
async function readUpTo(stream, limit) {
  const reader = stream.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { bytes: concat(chunks, length), more: false };
      chunks.push(value);
      length += value.length;
      if (length >= limit) {
        // Whether anything came after the limit isn't known without reading
        // on, so a stream this long counts as having more.
        await reader.cancel();
        return { bytes: concat(chunks, length).subarray(0, limit), more: true };
      }
    }
  } finally {
    reader.releaseLock?.();
  }
}

function concat(chunks, length) {
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

function decodeXml(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  return new TextDecoder("utf-8").decode(bytes);
}

// The data of one entry that is stored (method 0) or deflated (method 8),
// at most `textLimit` bytes of it once decompressed, and whether there was
// more. Null when it's encrypted, stored some other way, over
// `compressedLimit`, or its headers don't fit the file. A deflated entry is
// decompressed with the browser's DecompressionStream ("deflate-raw").
async function readEntryData(readRange, size, entry, compressedLimit, textLimit) {
  if (entry.encrypted || (entry.method !== 0 && entry.method !== 8)) return null;
  if (entry.compressedSize === null || entry.localOffset === null) return null;
  if (entry.compressedSize > compressedLimit) return null;
  if (entry.localOffset + 30 > size) return null;
  try {
    const local = view(await readRange(entry.localOffset, entry.localOffset + 30));
    if (local.getUint32(0, true) !== LOCAL_HEADER) return null;
    const dataStart = entry.localOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > size) return null;
    const data = await readRange(dataStart, dataEnd);
    return entry.method === 0
      ? { bytes: data.subarray(0, textLimit), more: data.length > textLimit }
      : await readUpTo(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")), textLimit);
  } catch {
    return null;
  }
}

// An Office package's Content Types stream, as text: { text, complete },
// where complete says the whole stream was read; or null when it couldn't
// be read (encrypted, stored some other way, over the caps, or malformed).
// Only its first limits.contentTypesTextBytes are decompressed.
export async function readContentTypesText(readRange, size, entry, limits = ZIP_LIMITS) {
  const read = await readEntryData(readRange, size, entry, limits.contentTypesCompressedBytes, limits.contentTypesTextBytes);
  return read === null ? null : { text: decodeXml(read.bytes), complete: !read.more };
}

// Whether a Content Types stream names the VBA Project part's content
// type: true, false, or null when it couldn't be read whole enough to say.
export function macroProjectIn(contentTypes) {
  if (contentTypes === null) return null;
  if (contentTypes.text.toLowerCase().includes(MACRO_PROJECT_TYPE.toLowerCase())) return true;
  return contentTypes.complete ? false : null;
}

// Whether an Office package's Content Types stream names the VBA Project
// part's content type: true, false, or null (decision 0047 §4.2).
export async function readContentTypes(readRange, size, entry, limits = ZIP_LIMITS) {
  return macroProjectIn(await readContentTypesText(readRange, size, entry, limits));
}

// Which Office program a package belongs to, by its main part's content
// type (decision 0048 §3.4): the ordinary types as IANA's registry lists
// them, and the macro-enabled ones [MS-OFFMACRO2] names. Null for none.
const OFFICE_MAIN_TYPES = Object.freeze([
  ["word-document", [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
    "application/vnd.ms-word.document.macroEnabled.main+xml",
    "application/vnd.ms-word.template.macroEnabledTemplate.main+xml"
  ]],
  ["excel-workbook", [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
    "application/vnd.ms-excel.sheet.macroEnabled.main+xml",
    "application/vnd.ms-excel.template.macroEnabled.main+xml"
  ]],
  ["powerpoint-presentation", [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml",
    "application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml",
    "application/vnd.ms-powerpoint.slideshow.macroEnabled.main+xml",
    "application/vnd.ms-powerpoint.template.macroEnabled.main+xml"
  ]]
]);

export function officeKindIn(contentTypes) {
  if (contentTypes === null) return null;
  const text = contentTypes.text.toLowerCase();
  for (const [kind, types] of OFFICE_MAIN_TYPES) {
    if (types.some((type) => text.includes(type.toLowerCase()))) return kind;
  }
  return null;
}

// The media type an OpenDocument or EPUB package stores first, uncompressed,
// in an entry named "mimetype" (OASIS ODF 1.3 Part 2; W3C EPUB 3.3). Read
// only from the archive's first entry, stored, at most 128 bytes. Null for
// anything else.
export const MIMETYPE_NAME = "mimetype";

export async function readStoredMimetype(readRange, size, entry) {
  if (entry?.name !== MIMETYPE_NAME || entry.method !== 0) return null;
  const read = await readEntryData(readRange, size, entry, 128, 128);
  if (read === null || read.more) return null;
  return String.fromCharCode(...read.bytes);
}
