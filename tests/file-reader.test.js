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
    // Decision 0048 §3.3: no binary data bytes, so a text file.
    kind: "text",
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
    hiddenAfter: 0,
    entries: [
      { name: "a/", encrypted: false, folder: true },
      { name: "a/invoice.pdf.exe", encrypted: true, folder: false }
    ],
    entriesNotRead: 0,
    officePackage: null,
    package: null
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
  assert.deepEqual(hidden.archive, { readable: true, namesHidden: true, hiddenAfter: 0, entries: [], entriesNotRead: 0, officePackage: null, package: null });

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

// Decision 0048 §3.2: ISO 9660's "CD001" at byte 32,769, read beyond the
// first 4,096 bytes; and §3.2, §3.4: packages, read from the archive's list
// or its stored type.
test("an ISO image's identifier is read at byte 32,769", async () => {
  const image = new Uint8Array(32774 + 100);
  image[32768] = 0x01;
  image.set(text("CD001"), 32769);
  assert.equal((await readFileObservation(fileOf(image, "disk.iso"))).kind, "iso-image");
  // A file that ends before the identifier isn't read past its end.
  assert.equal((await readFileObservation(fileOf(image.subarray(0, 32772), "short.iso"))).kind, null);
});

test("packages: a Java app, Office, OpenDocument and EPUB", async () => {
  const jar = await readFileObservation(fileOf(zipBytes([{ name: "META-INF/MANIFEST.MF", data: "Manifest-Version: 1.0\n" }, { name: "Hello.class", data: "x" }]), "photo.jpg"));
  assert.equal(jar.kind, "zip");
  assert.equal(jar.archive.package, "java-archive");

  const docm = await readFileObservation(fileOf(zipBytes([{ name: "[Content_Types].xml", data: contentTypesXml({ macros: true }), method: 8 }]), "report.docm"));
  assert.equal(docm.archive.package, "word-document");
  assert.deepEqual(docm.archive.officePackage, { macroProject: true });

  for (const [type, kind] of [
    ["application/vnd.oasis.opendocument.text", "odf-text"],
    ["application/vnd.oasis.opendocument.spreadsheet", "odf-spreadsheet"],
    ["application/vnd.oasis.opendocument.presentation", "odf-presentation"],
    ["application/epub+zip", "epub"]
  ]) {
    const stored = await readFileObservation(fileOf(zipBytes([{ name: "mimetype", data: type }, { name: "content.xml", data: "<x/>" }]), "file.zip"));
    assert.equal(stored.archive.package, kind, type);
  }
  // A "mimetype" that's deflated, or not first, or names another type: none.
  for (const entries of [
    [{ name: "mimetype", data: "application/epub+zip", method: 8 }],
    [{ name: "a.txt", data: "x" }, { name: "mimetype", data: "application/epub+zip" }],
    [{ name: "mimetype", data: "text/plain" }]
  ]) {
    assert.equal((await readFileObservation(fileOf(zipBytes(entries), "file.zip"))).archive.package, null, JSON.stringify(entries));
  }
});

test("an empty ZIP is listed, with no files", async () => {
  const empty = await readFileObservation(fileOf(zipBytes([]), "empty.zip"));
  assert.equal(empty.kind, "zip-empty");
  assert.equal(empty.archive.readable, true);
  assert.deepEqual(empty.archive.entries, []);
});

// Decision 0049 §3.1, §3.2: an archive after other data, disk images known
// by their end, and Android apps.
const jpegStart = () => { const b = new Uint8Array(226); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };
const macProgramStart = () => { const b = new Uint8Array(300); b.set([0xcf, 0xfa, 0xed, 0xfe]); return b; };
const zipOf = () => zipBytes([{ name: "invoice.pdf.exe", data: "x" }, { name: "notes.txt", data: "y" }]);
const joined = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

test("a ZIP after a JPEG, a short text or a program is listed, with how many bytes come first", async () => {
  const photo = await readFileObservation(fileOf(joined(jpegStart(), zipOf()), "holiday.jpg"));
  assert.equal(photo.kind, "jpeg");
  assert.equal(photo.archive.hiddenAfter, 226);
  assert.deepEqual(photo.archive.entries.map((entry) => entry.name), ["invoice.pdf.exe", "notes.txt"]);

  // The whole start isn't text (the ZIP's bytes are in it); the bytes
  // before the ZIP are.
  const words = text("A short note before the archive.\n");
  const note = await readFileObservation(fileOf(joined(words, zipOf()), "note.txt"));
  assert.equal(note.kind, "text");
  assert.equal(note.archive.hiddenAfter, words.length);

  const program = await readFileObservation(fileOf(joined(macProgramStart(), zipOf()), "installer"));
  assert.equal(program.kind, "mac-program");
  assert.equal(program.archive.hiddenAfter, 300);

  // An ordinary ZIP, and a file with no ZIP at all.
  assert.equal((await readFileObservation(fileOf(zipOf(), "a.zip"))).archive.hiddenAfter, 0);
  assert.equal((await readFileObservation(fileOf(jpegStart(), "plain.jpg"))).archive, null);
});

test("disk images known by their end, and a dynamic VHD by its start", async () => {
  const trailer = new Uint8Array(512);
  trailer.set(text("koly"));
  trailer.set([0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x02, 0x00], 4);
  const dmg = joined(new Uint8Array([0x42, 0x5a, 0x68, 0x31]), new Uint8Array(2000), trailer);
  assert.equal((await readFileObservation(fileOf(dmg, "app.dmg"))).kind, "dmg-image");

  const footer = new Uint8Array(512);
  footer.set(text("conectix"));
  assert.equal((await readFileObservation(fileOf(joined(new Uint8Array(4096), footer), "disk.vhd"))).kind, "vhd-footer");
  assert.equal((await readFileObservation(fileOf(joined(footer, new Uint8Array(4096), footer), "disk.vhd"))).kind, "vhd-image");
  // Smaller than 512 bytes: the trailer can't be there.
  assert.equal((await readFileObservation(fileOf(trailer.subarray(0, 100), "short.dmg"))).kind, null);
});

test("an Android app, signed or not, before a Java app", async () => {
  const apk = await readFileObservation(fileOf(zipBytes([{ name: "AndroidManifest.xml", data: "x" }, { name: "classes.dex", data: "dex" }]), "game.apk"));
  assert.equal(apk.archive.package, "android-app");
  const signed = await readFileObservation(
    fileOf(zipBytes([{ name: "AndroidManifest.xml", data: "x" }, { name: "classes.dex", data: "dex" }, { name: "META-INF/MANIFEST.MF", data: "Manifest-Version: 1.0" }]), "game.apk")
  );
  assert.equal(signed.archive.package, "android-app");
  // The manifest alone isn't enough.
  const half = await readFileObservation(fileOf(zipBytes([{ name: "AndroidManifest.xml", data: "x" }]), "x.zip"));
  assert.equal(half.archive.package, null);
});
