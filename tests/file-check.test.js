// Tests for extension/file-check/file-check.js, the file check page
// (decision 0047 §4), on the fake page with the real presentation.js, the
// real reader and the real rules. What Brave does with a chosen or dropped
// file is the Brave check's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fakePage, loadPage } from "./helpers/fake-page.js";
import { zipBytes, fileOf, contentTypesXml, windowsProgramStart } from "./helpers/zip-bytes.js";

const HTML = readFileSync(new URL("../extension/file-check/file-check.html", import.meta.url), "utf8");
const SOURCE = readFileSync(new URL("../extension/file-check/file-check.js", import.meta.url), "utf8");
const PRESENTATION = readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8");
const PAGE = new URL("../extension/file-check/file-check.js", import.meta.url).href;

const IDS = {
  "drop-zone": "section",
  "choose-button": "button",
  "file-input": "input",
  status: "p",
  result: "section",
  "result-heading": "h2",
  "result-name-note": "p",
  "result-size": "p",
  "result-kind": "p",
  "result-archive": "div",
  "result-findings": "ul",
  "result-empty": "p",
  "result-codes-note": "p",
  fingerprint: "section",
  "fingerprint-value": "p",
  "fingerprint-actions": "div",
  "copy-button": "button",
  "virustotal-link": "a",
  "copy-status": "span",
  "fingerprint-explanation": "p"
};

async function openPage({ clipboardFails = false } = {}) {
  const page = fakePage(IDS);
  page.byId.result.hidden = true;
  page.byId.fingerprint.hidden = true;
  const presentation = vm.createContext({ document: page.document });
  vm.runInContext(PRESENTATION, presentation);
  const windowListeners = {};
  const writes = [];
  const module = await loadPage(PAGE, {
    document: page.document,
    window: { addEventListener: (type, listener) => (windowListeners[type] ??= []).push(listener) },
    navigator: {
      clipboard: {
        writeText: async (text) => {
          if (clipboardFails) throw new DOMException("Document is not focused.", "NotAllowedError");
          writes.push(text);
        }
      }
    },
    describeFindingType: presentation.describeFindingType,
    describeFindingContext: presentation.describeFindingContext,
    createSeverityBadge: presentation.createSeverityBadge,
    showReason: presentation.showReason,
    showElementText: presentation.showElementText,
    REASON_CODES_NOTE: vm.runInContext("REASON_CODES_NOTE", presentation),
    ELEMENT_CODES_NOTE: vm.runInContext("ELEMENT_CODES_NOTE", presentation)
  });
  const byId = (id) => page.byId[id];
  const fireWindow = async (type, fields) => {
    const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...fields };
    const results = (windowListeners[type] ?? []).map((listener) => listener(event));
    await Promise.all(results);
    return event;
  };
  return {
    page,
    module,
    byId,
    writes,
    text: (id) => byId(id).text,
    shown: (id) => !byId(id).hidden,
    findings: () => byId("result-findings").children,
    archiveLines: () => byId("result-archive").children.map((child) => child.textContent),
    fireWindow,
    choose: async (file) => {
      byId("file-input").files = [file];
      await byId("file-input").dispatch("change");
    }
  };
}

const text = (value) => new TextEncoder().encode(value);

test("the page: its parts, presentation.js first, and a VirusTotal link that carries nothing", () => {
  for (const id of Object.keys(IDS)) assert.ok(HTML.includes(`id="${id}"`), id);
  assert.ok(HTML.indexOf('src="../popup/presentation.js"') < HTML.indexOf('src="file-check.js"'));
  assert.match(HTML, /<input id="file-input" type="file" hidden>/);
  assert.match(HTML, /<a id="virustotal-link" href="https:\/\/www\.virustotal\.com\/" target="_blank" rel="noreferrer">Open VirusTotal<\/a>/);
  assert.match(HTML, /WebSentinel reads it on this computer and sends it nowhere\. It doesn't open or run the file\./);
});

// Decision 0047 §4.1: this file presents. The reader and the rules are the
// modules it imports; it reads no bytes, sends nothing and keeps nothing.
test("the page reads no bytes itself, sends nothing and keeps nothing", () => {
  assert.doesNotMatch(SOURCE, /\bfile\.slice\(|arrayBuffer|FileReader|\.stream\(|DataView|Uint8Array|crypto\.subtle/);
  assert.doesNotMatch(SOURCE, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|chrome\.|localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(SOURCE, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test("Choose a file opens the browser's chooser", async () => {
  const page = await openPage();
  await page.byId("choose-button").dispatch("click");
  assert.deepEqual(page.page.clicks.map((click) => click.tagName), ["INPUT"]);
});

test("a 'PDF' that starts like a Windows program: the finding, the facts and the fingerprint", async () => {
  const page = await openPage();
  await page.choose(fileOf(windowsProgramStart(0x80, 2048), "invoice.pdf"));

  assert.equal(page.text("status"), "Checked");
  assert.ok(page.shown("result"));
  assert.equal(page.byId("result-heading").textContent, "invoice.pdf");
  assert.equal(page.byId("result-size").textContent, "Size: 2.0 KB");
  assert.equal(page.byId("result-kind").textContent, "It starts the way a Windows program does.");
  const [finding] = page.findings();
  assert.match(finding.text, /Severity: Medium/);
  assert.match(finding.text, /File doesn't match its name/);
  assert.match(finding.text, /A program named to look like a document is a common way to get one opened by mistake\./);
  assert.match(finding.text, /Its name ends in "\.pdf", which is a document, but it starts the way a Windows program does\./);
  assert.match(finding.text, /WebSentinel read the file's first bytes\. It didn't run the file or check what it does\./);
  assert.equal(page.shown("result-empty"), false);

  assert.ok(page.shown("fingerprint"));
  assert.match(page.byId("fingerprint-value").textContent, /^[0-9a-f]{64}$/);
  assert.ok(page.shown("fingerprint-actions"));
  assert.match(page.text("fingerprint-explanation"), /That sends VirusTotal the fingerprint, not the file\./);
  assert.match(page.text("fingerprint-explanation"), /VirusTotal may share what's uploaded with its paying customers\./);
});

test("a file with nothing to report says so, with the caveat", async () => {
  const page = await openPage();
  await page.choose(fileOf(text("%PDF-1.7\nhello"), "notes.pdf"));
  assert.equal(page.byId("result-kind").textContent, "It starts the way a PDF document does.");
  assert.equal(page.findings().length, 0);
  assert.equal(page.text("result-empty"), "WebSentinel found nothing to report about this file. That doesn't mean it's safe.");
  assert.ok(page.shown("result-empty"));

  await page.choose(fileOf(text("hello"), "notes.txt"));
  assert.equal(page.byId("result-kind").textContent, "It starts the way a text file does.");
  // Bytes with nothing known about them still say so.
  await page.choose(fileOf(new Uint8Array([0x00, 0x01, 0x02, 0x03]), "data.bin"));
  assert.equal(page.byId("result-kind").textContent, "WebSentinel doesn't recognise how it starts.");
});

test("an archive: its counts, what wasn't opened, and an entry's name with its direction character written as a code", async () => {
  const page = await openPage();
  await page.choose(
    fileOf(
      zipBytes([
        { name: "docs/" },
        { name: "docs/invoice\u202efdp.pdf.exe", data: "x" },
        { name: "docs/scan.jpg.exe", data: "x" },
        { name: "setup.exe", data: "x" },
        { name: "inner.zip", data: "x" },
        { name: "readme.txt", data: "x", encrypted: true }
      ]),
      "photos\u202egpj.zip"
    )
  );

  assert.equal(page.byId("result-heading").textContent, "photos[U+202E]gpj.zip");
  assert.ok(page.shown("result-name-note"));
  assert.equal(page.byId("result-kind").textContent, "It starts the way a ZIP archive does.");
  assert.deepEqual(page.archiveLines(), [
    "It holds 5 files and 1 folder.",
    "Among them: 3 programs or installers, 1 archive and 1 other.",
    "WebSentinel doesn't open an archive inside an archive.",
    "WebSentinel read the archive's list of files. It didn't unpack any of them."
  ]);
  const types = page.findings().map((item) => item.text);
  assert.equal(types.length, 2);
  assert.match(types[0], /Archive holds a file with a misleading name/);
  // The entry's name is quoted with its direction character as a code, and
  // the note says why (decision 0019).
  assert.ok(types[0].includes('It holds "docs/invoice[U+202E]fdp.pdf.exe": ".exe" is a program or installer'));
  assert.match(types[0], /It holds "docs\/scan\.jpg\.exe": "\.exe" is a program or installer, though the "\.jpg" before it makes it look like an image\./);
  assert.ok(page.shown("result-codes-note"));
  assert.match(page.text("result-codes-note"), /written as their Unicode code point/);
  assert.match(types[1], /Archive is protected with a password/);
  assert.match(types[1], /1 of its 5 files is protected with a password\./);
});

test("a long list, an unreadable list, hidden names and an unread Office list are said plainly", async () => {
  const { describeArchive } = (await openPage()).module;
  assert.deepEqual(describeArchive({ readable: false }), ["WebSentinel couldn't read this archive's list of files."]);
  assert.deepEqual(describeArchive({ readable: true, namesHidden: true, entries: [] }), ["WebSentinel can't list its files: their names are hidden."]);
  assert.deepEqual(describeArchive({ readable: true, namesHidden: false, entries: [], entriesNotRead: 0, officePackage: null }), ["It holds no files."]);
  const entries = Array.from({ length: 3 }, (_, n) => ({ name: `${n}.txt`, folder: false, encrypted: false }));
  assert.deepEqual(describeArchive({ readable: true, namesHidden: false, entries, entriesNotRead: 1234, officePackage: { macroProject: null } }), [
    "It holds 3 files.",
    "WebSentinel read the first 3 files in its list. 1,234 more weren't read.",
    "WebSentinel couldn't read this Office file's list of contents, so it didn't check it for macros."
  ]);
});

test("an Office file with a macro project", async () => {
  const page = await openPage();
  await page.choose(
    fileOf(
      zipBytes([
        { name: "[Content_Types].xml", data: contentTypesXml({ macros: true }), method: 8 },
        { name: "word/document.xml", data: "<w/>" }
      ]),
      "report.docm"
    )
  );
  const [finding] = page.findings();
  assert.match(finding.text, /Severity: Low/);
  assert.match(finding.text, /Office file contains macros/);
  assert.match(finding.text, /It holds a macro project \(application\/vnd\.ms-office\.vbaProject\): code that can run inside the document\./);
});

test("Copy puts the fingerprint on the clipboard, and says when it couldn't", async () => {
  const page = await openPage();
  await page.choose(fileOf(text("abc"), "abc.txt"));
  await page.byId("copy-button").dispatch("click");
  assert.deepEqual(page.writes, ["ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"]);
  assert.equal(page.text("copy-status"), "Copied");

  const failing = await openPage({ clipboardFails: true });
  await failing.choose(fileOf(text("abc"), "abc.txt"));
  await failing.byId("copy-button").dispatch("click");
  assert.equal(failing.text("copy-status"), "Couldn't copy");
});

test("a file over 256 MB gets no fingerprint, and no Copy or link", async () => {
  const page = await openPage();
  const size = 300 * 1024 * 1024;
  const big = {
    name: "movie.mp4",
    size,
    slice: (start, end) => new Blob([new Uint8Array(Math.max(0, Math.min(end, size) - start))]),
    arrayBuffer: () => assert.fail("the whole file isn't read")
  };
  await page.choose(big);
  assert.equal(page.byId("fingerprint-value").textContent, "This file is over 256 MB, so WebSentinel didn't work out its fingerprint.");
  assert.equal(page.shown("fingerprint-actions"), false);
  assert.equal(page.shown("fingerprint-explanation"), false);
});

test("a file that can't be read says so and shows no result", async () => {
  const page = await openPage();
  await page.choose({ name: "gone.pdf", size: 10, slice: () => ({ arrayBuffer: () => Promise.reject(new Error("NotReadableError")) }) });
  assert.equal(page.text("status"), "WebSentinel couldn't read this file. It may have been moved or deleted since you chose it.");
  assert.equal(page.shown("result"), false);
  assert.equal(page.shown("fingerprint"), false);
});

test("dropping: files only, one at a time, and the page never opens the file", async () => {
  const page = await openPage();
  const files = { types: ["Files"], files: [fileOf(text("%PDF-1.4"), "a.pdf")] };

  const over = await page.fireWindow("dragover", { dataTransfer: files });
  assert.ok(over.defaultPrevented);
  assert.equal(page.byId("drop-zone").dataset.dragging, "true");

  const words = await page.fireWindow("dragover", { dataTransfer: { types: ["text/plain"], files: [] } });
  assert.equal(words.defaultPrevented, false);

  const two = await page.fireWindow("drop", { dataTransfer: { types: ["Files"], files: [files.files[0], files.files[0]] } });
  assert.ok(two.defaultPrevented);
  assert.equal(page.text("status"), "Drop one file at a time.");
  assert.equal(page.byId("drop-zone").dataset.dragging, undefined);

  const one = await page.fireWindow("drop", { dataTransfer: files });
  assert.ok(one.defaultPrevented);
  assert.equal(page.text("status"), "Checked");
  assert.equal(page.byId("result-heading").textContent, "a.pdf");
});

test("a newer file wins over one still being read", async () => {
  const page = await openPage();
  const first = page.module.checkFile(fileOf(text("first"), "first.txt"));
  const second = page.module.checkFile(fileOf(text("second"), "second.txt"));
  assert.equal(await first, null);
  assert.notEqual(await second, null);
  assert.equal(page.byId("result-heading").textContent, "second.txt");
});

test("sizes read naturally", async () => {
  const { describeSize } = (await openPage()).module;
  assert.equal(describeSize(1), "1 byte");
  assert.equal(describeSize(512), "512 bytes");
  assert.equal(describeSize(1536), "1.5 KB");
  assert.equal(describeSize(12 * 1024 * 1024), "12 MB");
  assert.equal(describeSize(3 * 1024 ** 3), "3.0 GB");
  assert.equal(describeSize(-1), "");
});

// Decision 0048 §3.2, §3.4: a package is named in its own line, before the
// archive's counts.
test("F37: packages are named before the counts", async () => {
  const { describeArchive, describePackage } = (await openPage()).module;
  assert.equal(describePackage("java-archive"), "It's a ZIP archive holding a Java manifest (META-INF/MANIFEST.MF), as a Java app (JAR) does.");
  assert.equal(describePackage("word-document"), "It's a ZIP archive laid out as a Word document.");
  assert.equal(describePackage("odf-spreadsheet"), "It's a ZIP archive laid out as an OpenDocument spreadsheet.");
  assert.equal(describePackage("epub"), "It's a ZIP archive laid out as an e-book (EPUB).");
  assert.equal(describePackage(null), null);
  const entries = [{ name: "word/document.xml", folder: false, encrypted: false }];
  assert.deepEqual(describeArchive({ readable: true, namesHidden: false, entries, entriesNotRead: 0, officePackage: { macroProject: false }, package: "word-document" }), [
    "It's a ZIP archive laid out as a Word document.",
    "It holds 1 file."
  ]);
});

test("F37: a Java app named photo.jpg, end to end", async () => {
  const page = await openPage();
  await page.choose(fileOf(zipBytes([{ name: "META-INF/MANIFEST.MF", data: "Manifest-Version: 1.0\n" }, { name: "Hello.class", data: "x" }]), "photo.jpg"));
  assert.equal(page.byId("result-kind").textContent, "It starts the way a ZIP archive does.");
  assert.equal(page.archiveLines()[0], "It's a ZIP archive holding a Java manifest (META-INF/MANIFEST.MF), as a Java app (JAR) does.");
  const [finding] = page.findings();
  assert.match(finding.text, /File doesn't match its name/);
  assert.match(finding.text, /but it holds a Java app's manifest \(META-INF\/MANIFEST\.MF\)\./);
});

// Decision 0049 §3.1, §3.2: where a hidden archive starts, a kind known by
// its end, and an Android app.
test("F37: a JPEG with a ZIP after it, end to end", async () => {
  const page = await openPage();
  const before = new Uint8Array(226);
  before.set([0xff, 0xd8, 0xff, 0xe0]);
  const zip = zipBytes([{ name: "notes.txt", data: "x" }]);
  await page.choose(fileOf(new Uint8Array([...before, ...zip]), "holiday.jpg"));
  assert.equal(page.byId("result-kind").textContent, "It starts the way a JPEG image does.");
  assert.equal(page.archiveLines()[0], "It holds a ZIP archive after its first 226 bytes.");
  const [finding] = page.findings();
  assert.match(finding.text, /Severity: Low/);
  assert.match(finding.text, /File holds an archive after its own data/);
  assert.match(finding.text, /A file can carry another inside it\./);
});

test("F37: a kind known by its end reads 'ends the way', and an Android app is named", async () => {
  const page = await openPage();
  const trailer = new Uint8Array(512);
  trailer.set([0x6b, 0x6f, 0x6c, 0x79, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x02, 0x00]);
  await page.choose(fileOf(new Uint8Array([0x78, 0x01, ...new Uint8Array(1000), ...trailer]), "manual.pdf"));
  assert.equal(page.byId("result-kind").textContent, "It ends the way a macOS disk image (DMG) does.");
  assert.match(page.findings()[0].text, /but it ends the way a macOS disk image \(DMG\) does\./);
  // Decision 0049 §3.2a (flag F38): the evidence came from the file's end.
  assert.match(page.findings()[0].text, /WebSentinel read the file's last bytes\. It didn't run the file or check what it does\./);
  assert.doesNotMatch(page.findings()[0].text, /first bytes/);
  const { describePackage } = page.module;
  assert.equal(describePackage("android-app"), "It's a ZIP archive holding AndroidManifest.xml and classes.dex, as an Android app (APK) does.");
});
