// Tests for extension/file-check/file-reader.js (decision 0047 §4.2): the
// observation for one File, from the browser's own File, Blob and Web Crypto
// as Node provides them.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileObservation, FILE_CHECK_LIMITS } from "../extension/file-check/file-reader.js";
import { zipBytes, fileOf, contentTypesXml, windowsProgramStart } from "./helpers/zip-bytes.js";

const text = (value) => new TextEncoder().encode(value);

test("the fingerprint limit is 256 MB", () => {
  assert.equal(FILE_CHECK_LIMITS.fingerprintBytes, 256 * 1024 * 1024);
});

test("a plain file: its name, size, kind and SHA-256", async () => {
  const observation = await readFileObservation(fileOf(text("abc"), "notes.txt"));
  assert.deepEqual(observation, {
    readable: true,
    name: "notes.txt",
    size: 3,
    kind: null,
    archive: null,
    // SHA-256("abc"), FIPS 180-2's example.
    fingerprint: { sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" }
  });
});

test("a 'PDF' that starts like a Windows program, with PE\\0\\0 inside or past the first 4,096 bytes", async () => {
  for (const offset of [0x80, 5000]) {
    const observation = await readFileObservation(fileOf(windowsProgramStart(offset), "invoice.pdf"));
    assert.equal(observation.kind, "windows-program", `offset ${offset}`);
  }
  // An offset past the end of the file: not a program.
  const short = new Uint8Array(0x40);
  short.set([0x4d, 0x5a]);
  new DataView(short.buffer).setUint32(0x3c, 0x1000, true);
  assert.equal((await readFileObservation(fileOf(short, "invoice.pdf"))).kind, null);
});

test("an archive: its entries, without the reader's own fields, and no Office package", async () => {
  const observation = await readFileObservation(
    fileOf(zipBytes([{ name: "a/" }, { name: "a/invoice.pdf.exe", data: "x", encrypted: true }]), "photos.zip")
  );
  assert.equal(observation.kind, "zip");
  assert.deepEqual(observation.archive, {
    readable: true,
    namesHidden: false,
    entries: [
      { name: "a/", encrypted: false, folder: true },
      { name: "a/invoice.pdf.exe", encrypted: true, folder: false }
    ],
    entriesNotRead: 0,
    officePackage: null
  });
});

test("an Office package says whether it declares a macro project", async () => {
  for (const macros of [true, false]) {
    const bytes = zipBytes([
      { name: "[Content_Types].xml", data: contentTypesXml({ macros }), method: 8 },
      { name: "word/document.xml", data: "<w/>" }
    ]);
    const observation = await readFileObservation(fileOf(bytes, "report.docm"));
    assert.deepEqual(observation.archive.officePackage, { macroProject: macros });
  }
});

test("hidden names and an unreadable list are facts, not errors", async () => {
  const hidden = await readFileObservation(fileOf(zipBytes([{ name: "a.txt" }], { centralFlag13: true }), "secret.zip"));
  assert.deepEqual(hidden.archive, { readable: true, namesHidden: true, entries: [], entriesNotRead: 0, officePackage: null });

  // Its flags (bytes 6 and 7) are zero, so it doesn't claim hidden names.
  const broken = await readFileObservation(fileOf(text("PK\u0003\u0004\u0014\u0000\u0000\u0000 then nothing a ZIP needs"), "broken.zip"));
  assert.equal(broken.kind, "zip");
  assert.deepEqual(broken.archive, { readable: false });
});

test("a file over the limit gets no fingerprint, and one that can't be read is said so", async () => {
  const observation = await readFileObservation(fileOf(text("0123456789"), "big.bin"), { ...FILE_CHECK_LIMITS, fingerprintBytes: 9 });
  assert.deepEqual(observation.fingerprint, { skipped: "too-large" });

  // A file moved or deleted after it was chosen: the browser rejects the read.
  const gone = {
    name: "gone.pdf",
    size: 10,
    slice: () => ({ arrayBuffer: () => Promise.reject(new Error("NotReadableError")) }),
    arrayBuffer: () => Promise.reject(new Error("NotReadableError"))
  };
  assert.deepEqual(await readFileObservation(gone), { readable: false, name: "gone.pdf", size: 10 });
});
