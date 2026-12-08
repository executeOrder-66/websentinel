// Tests for extension/file-check/zip-directory.js (decision 0047 §4.2, §4.5):
// an archive's list of files read from its central directory, unpacking
// nothing, with every offset checked; and the one capped read of an Office
// package's Content Types stream.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import {
  ZIP_LIMITS,
  CONTENT_TYPES_NAME,
  findEndRecord,
  listZip,
  namesHidden,
  readContentTypes
} from "../extension/file-check/zip-directory.js";
import { zipBytes, contentTypesXml } from "./helpers/zip-bytes.js";

// A readRange over bytes in memory, counting what was read.
function reader(bytes) {
  const reads = [];
  const read = async (start, end) => {
    reads.push([start, end]);
    return bytes.slice(start, end);
  };
  return { read, reads };
}

async function list(bytes, limits = ZIP_LIMITS) {
  return listZip(reader(bytes).read, bytes.length, limits);
}

test("the limits are decision 0047 §4.5's", () => {
  assert.equal(ZIP_LIMITS.tailBytes, 65557);
  assert.equal(ZIP_LIMITS.directoryBytes, 16 * 1024 * 1024);
  assert.equal(ZIP_LIMITS.entries, 100000);
  assert.equal(ZIP_LIMITS.contentTypesCompressedBytes, 256 * 1024);
  assert.equal(ZIP_LIMITS.contentTypesTextBytes, 1024 * 1024);
});

test("lists names, folders and password flags, reading only the end and the directory", async () => {
  const bytes = zipBytes([
    { name: "docs/" },
    { name: "docs/readme.txt", data: "hello" },
    { name: "invoice.pdf.exe", data: "x", encrypted: true },
    { name: "locked.txt", data: "y", aes: true },
    { name: "marker-only.txt", data: "z", rawMethod: 99 }
  ]);
  const { read, reads } = reader(bytes);
  const result = await listZip(read, bytes.length);
  assert.equal(result.readable, true);
  assert.equal(result.total, 5);
  assert.equal(result.entriesNotRead, 0);
  assert.deepEqual(
    result.entries.map(({ name, folder, encrypted }) => ({ name, folder, encrypted })),
    [
      { name: "docs/", folder: true, encrypted: false },
      { name: "docs/readme.txt", folder: false, encrypted: false },
      { name: "invoice.pdf.exe", folder: false, encrypted: true },
      { name: "locked.txt", folder: false, encrypted: true },
      // Method 99 alone, "AE-x encryption marker", counts too.
      { name: "marker-only.txt", folder: false, encrypted: true }
    ]
  );
  // Three reads: the tail (here the whole small file), the 4 bytes where
  // the directory should start (decision 0049 §3.1), and the directory.
  assert.equal(reads.length, 3);
  assert.equal(result.prefix, 0);
});

test("the end record is found after a comment of 0 and of 65,535 bytes", async () => {
  for (const comment of ["", "c".repeat(65535)]) {
    const bytes = zipBytes([{ name: "a.txt", data: "a" }], { comment });
    const result = await list(bytes);
    assert.equal(result.readable, true, `comment of ${comment.length}`);
    assert.equal(result.entries[0].name, "a.txt");
  }
  // A comment whose length doesn't reach the end isn't an end record.
  const bytes = zipBytes([{ name: "a.txt" }], { comment: "abc" });
  assert.equal(findEndRecord(bytes.subarray(0, bytes.length - 1)), null);
  // Nor is one followed by more bytes: the record must end the file.
  const trailing = new Uint8Array([...zipBytes([{ name: "a.txt" }]), 0x6a, 0x75, 0x6e, 0x6b]);
  assert.equal(findEndRecord(trailing), null);
  assert.deepEqual(await list(trailing), { readable: false });
});

test("ZIP64's record is followed when the end record's fields are all ones", async () => {
  const result = await list(zipBytes([{ name: "a.txt" }, { name: "b.txt" }], { zip64: true }));
  assert.equal(result.readable, true);
  assert.deepEqual(result.entries.map((entry) => entry.name), ["a.txt", "b.txt"]);
});

test("names are UTF-8 with bit 11, or when they're valid UTF-8 anyway", async () => {
  const result = await list(
    zipBytes([
      { name: "r\u00e9sum\u00e9.pdf", utf8: true },
      { name: "invoice\u202efdp.exe" },
      { name: "cp437", nameBytes: new Uint8Array([0x63, 0x82, 0x2e, 0x74, 0x78, 0x74]) }
    ])
  );
  assert.deepEqual(result.entries.map((entry) => entry.name), ["r\u00e9sum\u00e9.pdf", "invoice\u202efdp.exe", "c\ufffd.txt"]);
});

test("anything that doesn't fit makes the list unreadable, never guessed", async () => {
  const good = zipBytes([{ name: "a.txt", data: "a" }, { name: "b.txt", data: "b" }]);
  const cases = {
    "no end record": new TextEncoder().encode("PK\u0003\u0004 and nothing else"),
    "a count past the headers": zipBytes([{ name: "a.txt" }], { entryCount: 2 }),
    "a directory larger than the file": zipBytes([{ name: "a.txt" }], { directorySizeDelta: 1000 }),
    "a directory cut short": zipBytes([{ name: "a.txt" }, { name: "b.txt" }], { directorySizeDelta: -5 }),
    "the end record's offset changed": (() => {
      const bytes = good.slice();
      const view = new DataView(bytes.buffer);
      view.setUint32(bytes.length - 22 + 16, bytes.length, true);
      return bytes;
    })(),
    "a split archive": (() => {
      const bytes = good.slice();
      new DataView(bytes.buffer).setUint16(bytes.length - 22 + 4, 1, true);
      return bytes;
    })(),
    "a header's name past the directory": (() => {
      const bytes = zipBytes([{ name: "a.txt" }]);
      const view = new DataView(bytes.buffer);
      const directoryOffset = view.getUint32(bytes.length - 22 + 16, true);
      view.setUint16(directoryOffset + 28, 500, true);
      return bytes;
    })(),
    "a ZIP64 marker with no locator": (() => {
      const bytes = good.slice();
      new DataView(bytes.buffer).setUint16(bytes.length - 22 + 10, 0xffff, true);
      return bytes;
    })()
  };
  for (const [label, bytes] of Object.entries(cases)) {
    assert.deepEqual(await list(bytes), { readable: false }, label);
  }
});

test("past the entry limit, the first entries are read and the rest counted", async () => {
  const entries = Array.from({ length: 12 }, (_, n) => ({ name: `f${n}.txt` }));
  const result = await list(zipBytes(entries), { ...ZIP_LIMITS, entries: 5 });
  assert.equal(result.readable, true);
  assert.equal(result.entries.length, 5);
  assert.equal(result.entriesNotRead, 7);
});

test("past the directory's byte limit, the headers that fit are read and the rest counted", async () => {
  const entries = Array.from({ length: 10 }, (_, n) => ({ name: `file-${n}.txt` }));
  // Each header here is 46 + 10 bytes; 200 bytes hold three.
  const result = await list(zipBytes(entries), { ...ZIP_LIMITS, directoryBytes: 200 });
  assert.equal(result.readable, true);
  assert.equal(result.entries.length, 3);
  assert.equal(result.entriesNotRead, 7);
});

test("100,001 entries: 100,000 are read and 1 counted", async () => {
  const entries = Array.from({ length: 100001 }, (_, n) => ({ name: `${n}` }));
  const result = await list(zipBytes(entries, { zip64: true }));
  assert.equal(result.entries.length, 100000);
  assert.equal(result.entriesNotRead, 1);
});

test("bit 13 in the first local header says the names are hidden", () => {
  assert.equal(namesHidden(zipBytes([{ name: "a.txt" }], { centralFlag13: true })), true);
  assert.equal(namesHidden(zipBytes([{ name: "a.txt" }])), false);
  assert.equal(namesHidden(new Uint8Array([0x50, 0x4b])), false);
});

async function contentTypes(entry, limits = ZIP_LIMITS) {
  const bytes = zipBytes([entry, { name: "word/document.xml", data: "<w/>" }]);
  const listed = await list(bytes);
  const found = listed.entries.find((item) => item.name === CONTENT_TYPES_NAME);
  return readContentTypes(reader(bytes).read, bytes.length, found, limits);
}

test("the Content Types stream, stored or deflated, says whether there's a macro project", async () => {
  for (const method of [0, 8]) {
    assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: contentTypesXml({ macros: true }), method }), true, `method ${method}`);
    assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: contentTypesXml({ macros: false }), method }), false, `method ${method}`);
  }
  // The content type is case-insensitive, as MIME types are.
  assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: "<Types>APPLICATION/VND.MS-OFFICE.VBAPROJECT</Types>" }), true);
});

test("the Content Types stream isn't read past its caps, or when it's locked or stored some other way", async () => {
  const big = contentTypesXml({ macros: false }) + " ".repeat(300 * 1024);
  assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: big }), null, "over 256 KB stored");
  // Deflated, small, but decompressing past the text cap without the type.
  const bomb = " ".repeat(2 * 1024 * 1024);
  assert.ok(deflateRawSync(bomb).length < 256 * 1024);
  assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: bomb, method: 8 }), null, "past 1 MB decompressed");
  // The type within the first 1 MB is still found.
  assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: contentTypesXml({ macros: true }) + bomb, method: 8 }), true);
  assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: contentTypesXml({ macros: true }), encrypted: true }), null, "encrypted");
  assert.equal(await contentTypes({ name: CONTENT_TYPES_NAME, data: contentTypesXml({ macros: true }), aes: true }), null, "AE-x");
  const bytes = zipBytes([{ name: CONTENT_TYPES_NAME, data: "x" }]);
  const entry = { ...(await list(bytes)).entries[0], method: 12 };
  assert.equal(await readContentTypes(reader(bytes).read, bytes.length, entry), null, "another method");
  assert.equal(await readContentTypes(reader(bytes).read, bytes.length, { ...entry, method: 0, localOffset: bytes.length }), null, "past the end");
});

// Decision 0049 §3.1: a ZIP after other data, its offsets moved by the
// bytes before it, as Info-ZIP's unzip reads it.
test("a ZIP after other data is listed, its offsets moved by what comes before it", async () => {
  const before = new TextEncoder().encode("x".repeat(226));
  const zip = zipBytes([{ name: CONTENT_TYPES_NAME, data: contentTypesXml({ macros: true }), method: 8 }, { name: "a.txt", data: "a" }]);
  const bytes = new Uint8Array([...before, ...zip]);
  const result = await list(bytes);
  assert.equal(result.readable, true);
  assert.equal(result.prefix, 226);
  assert.deepEqual(result.entries.map((entry) => entry.name), [CONTENT_TYPES_NAME, "a.txt"]);
  // The local header is found where the moved offset says.
  assert.equal(await readContentTypes(reader(bytes).read, bytes.length, result.entries[0]), true);
  // No central header where the directory's size puts it: unreadable.
  const statedOffset = new DataView(zip.buffer).getUint32(zip.length - 22 + 16, true);
  const wrong = bytes.slice();
  wrong[before.length + statedOffset] = 0;
  assert.deepEqual(await list(wrong), { readable: false });
});
