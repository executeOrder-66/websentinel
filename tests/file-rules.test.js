// Tests for the file check's four rules (decision 0047 §4.4) and
// detection/file-findings.js, on observations written by hand in
// file-reader.js's shape.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFileNameMismatch, FILE_READ_REASON } from "../extension/detection/file-name-mismatch-rule.js";
import {
  detectArchiveNameMismatch,
  ARCHIVE_READ_REASON,
  MAX_ENTRY_REASONS,
  shortenName
} from "../extension/detection/archive-name-mismatch-rule.js";
import { detectArchivePassword, PASSWORD_REASON } from "../extension/detection/archive-password-rule.js";
import { detectOfficeMacros, MACRO_REASONS } from "../extension/detection/office-macros-rule.js";
import { collectFileFindings } from "../extension/detection/file-findings.js";

// Lesson 10.13.2 §6's list, as tests/download-type-mismatch-rule.test.js uses it.
const BANNED = /malicious|virus|malware|dangerous|unsafe|\bsafe\b|trying|attempt|steal|hack|phish|scam|trick|fake|harm|threat|attack|intend/i;

function file(name, kind = null, archive = null) {
  return { readable: true, name, size: 10, kind, archive, fingerprint: { skipped: "unreadable" } };
}

function archive(entries, extra = {}) {
  return { readable: true, namesHidden: false, entries, entriesNotRead: 0, officePackage: null, ...extra };
}

test("file-name-mismatch: a document's name on a program's bytes", () => {
  const finding = detectFileNameMismatch(file("invoice.pdf", "windows-program"));
  assert.deepEqual(finding, {
    type: "file-name-mismatch",
    severity: "medium",
    score: 25,
    reasons: ['Its name ends in ".pdf", which is a document, but it starts the way a Windows program does.', FILE_READ_REASON],
    count: 1
  });
  assert.match(
    detectFileNameMismatch(file("song.MP3", "windows-shortcut")).reasons[0],
    /^Its name ends in "\.mp3", which is an audio or video file, but it starts the way a Windows shortcut does\.$/
  );
  assert.match(detectFileNameMismatch(file("photos.zip", "mac-program")).reasons[0], /an archive, but it starts the way a macOS program does/);
});

test("file-name-mismatch: a double extension, alone or with the bytes", () => {
  assert.deepEqual(detectFileNameMismatch(file("report.pdf.exe", null)).reasons, [
    'Its name ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.',
    FILE_READ_REASON
  ]);
  // Chrome's copy number doesn't hide it.
  assert.ok(detectFileNameMismatch(file("report.pdf (1).exe", "windows-program")));
});

test("file-name-mismatch: no finding when the name promised nothing or told the truth", () => {
  for (const [name, kind] of [
    ["setup.exe", "windows-program"],
    ["setup", "windows-program"],
    ["data.bin", "windows-program"],
    ["invoice.pdf", "pdf"],
    ["invoice.pdf", null],
    ["report.docx", "zip"],
    ["photo.jpg", "png"],
    ["x.constructor", "windows-program"],
    ["archive.zip.exe.txt", null]
  ]) {
    assert.equal(detectFileNameMismatch(file(name, kind)), null, `${name} / ${kind}`);
  }
  assert.equal(detectFileNameMismatch({ readable: false, name: "a.pdf" }), null);
  assert.equal(detectFileNameMismatch(null), null);
});

test("archive-name-mismatch: each entry with a double extension, quoted, up to 10", () => {
  const finding = detectArchiveNameMismatch(
    file("photos.zip", "zip", archive([{ name: "a/", folder: true, encrypted: false }, { name: "a/invoice.pdf.exe", folder: false, encrypted: false }]))
  );
  assert.deepEqual(finding, {
    type: "archive-name-mismatch",
    severity: "medium",
    score: 25,
    reasons: ['It holds "a/invoice.pdf.exe": ".exe" is a program or installer, though the ".pdf" before it makes it look like a document.', ARCHIVE_READ_REASON],
    count: 1
  });

  const many = Array.from({ length: 14 }, (_, n) => ({ name: `scan${n}.jpg.scr`, folder: false, encrypted: false }));
  const capped = detectArchiveNameMismatch(file("x.zip", "zip", archive(many)));
  assert.equal(capped.count, 14);
  assert.equal(capped.reasons.length, MAX_ENTRY_REASONS + 2);
  assert.equal(capped.reasons.at(-2), "And 4 more like these.");
  const eleven = detectArchiveNameMismatch(file("x.zip", "zip", archive([...many, { name: "y.pdf.exe" }].slice(0, 11))));
  assert.equal(eleven.reasons.at(-2), "And 1 more like this.");
});

test("archive-name-mismatch: a program alone, a folder or an unreadable list is no finding", () => {
  for (const entries of [
    [{ name: "setup.exe" }, { name: "install.sh" }, { name: "readme.txt" }],
    [{ name: "report.pdf.exe/", folder: true }],
    [{ name: "folder.pdf/run.exe" }]
  ]) {
    assert.equal(detectArchiveNameMismatch(file("x.zip", "zip", archive(entries))), null, JSON.stringify(entries));
  }
  // A folder entry never counts, whatever its name.
  assert.equal(detectArchiveNameMismatch(file("x.zip", "zip", archive([{ name: "report.pdf.exe", folder: true }]))), null);
  assert.equal(detectArchiveNameMismatch(file("x.zip", "zip", { readable: false })), null);
  assert.equal(detectArchiveNameMismatch(file("x.zip", "zip", null)), null);
});

test("archive-name-mismatch: a long name is cut in the middle and keeps its end", () => {
  const name = `${"a".repeat(400)}.pdf.exe`;
  const shortened = shortenName(name);
  assert.equal([...shortened].length, 300);
  assert.ok(shortened.endsWith(".pdf.exe"));
  assert.ok(shortened.includes("..."));
  assert.equal(shortenName("short.pdf.exe"), "short.pdf.exe");
  // A character outside the BMP isn't split.
  assert.ok(!shortenName("\u{1F600}".repeat(400) + ".pdf.exe").includes("\ufffd"));
});

test("archive-password: how many files are locked, or that the names are hidden", () => {
  const entries = [
    { name: "a/", folder: true, encrypted: false },
    { name: "a/1.txt", folder: false, encrypted: true },
    { name: "a/2.txt", folder: false, encrypted: true },
    { name: "a/3.txt", folder: false, encrypted: false }
  ];
  assert.deepEqual(detectArchivePassword(file("x.zip", "zip", archive(entries))), {
    type: "archive-password",
    severity: "low",
    score: 10,
    reasons: ["2 of its 3 files are protected with a password.", PASSWORD_REASON],
    count: 1
  });
  assert.equal(
    detectArchivePassword(file("x.zip", "zip", archive([{ name: "only.txt", folder: false, encrypted: true }]))).reasons[0],
    "1 of its 1 file is protected with a password."
  );
  assert.deepEqual(detectArchivePassword(file("x.zip", "zip", archive([], { namesHidden: true }))).reasons, [
    "It hides the names of the files inside it.",
    PASSWORD_REASON
  ]);
  assert.equal(detectArchivePassword(file("x.zip", "zip", archive([{ name: "a.txt", folder: false, encrypted: false }]))), null);
  assert.equal(detectArchivePassword(file("x.zip", "zip", { readable: false })), null);
});

test("office-macros: only when the Content Types stream named a macro project", () => {
  assert.deepEqual(detectOfficeMacros(file("r.docm", "zip", archive([], { officePackage: { macroProject: true } }))), {
    type: "office-macros",
    severity: "low",
    score: 10,
    reasons: [...MACRO_REASONS],
    count: 1
  });
  for (const officePackage of [{ macroProject: false }, { macroProject: null }, null]) {
    assert.equal(detectOfficeMacros(file("r.docx", "zip", archive([], { officePackage }))), null, JSON.stringify(officePackage));
  }
});

test("collectFileFindings runs the four rules in order, and no reason uses a banned word", () => {
  const observation = file(
    "invoice.pdf.zip.exe",
    "windows-program",
    archive([{ name: "scan.jpg.exe", folder: false, encrypted: true }], { officePackage: { macroProject: true } })
  );
  const findings = collectFileFindings(observation);
  assert.deepEqual(findings.map((finding) => finding.type), ["file-name-mismatch", "archive-name-mismatch", "archive-password", "office-macros"]);
  for (const finding of findings) {
    for (const reason of finding.reasons) assert.doesNotMatch(reason, BANNED, reason);
  }
  assert.deepEqual(collectFileFindings(file("notes.txt")), []);
  // The lint fails when it should.
  assert.match("This file is trying to install a virus.", BANNED);
});

// Decision 0048 §3.2: the kinds that run or install, renamed like data,
// now give "File doesn't match its name"; a compound file and text don't.
test("F37: disguised disk images, packages, Java programs and scripts give the finding", () => {
  for (const [kind, words] of [
    ["iso-image", "a disk image (ISO 9660)"],
    ["vhdx-image", "a virtual hard disk (VHDX)"],
    ["macos-package", "a macOS installer package (xar)"],
    ["java-class", "a Java program (class file)"],
    ["script", "a script"]
  ]) {
    const finding = detectFileNameMismatch(file("invoice.pdf", kind));
    assert.ok(finding, kind);
    assert.equal(finding.reasons[0], `Its name ends in ".pdf", which is a document, but it starts the way ${words} does.`);
    for (const reason of finding.reasons) assert.doesNotMatch(reason, BANNED, reason);
  }
  for (const kind of ["compound-file", "text", "html", "xml", "tar", "matroska", null]) {
    assert.equal(detectFileNameMismatch(file("invoice.pdf", kind)), null, String(kind));
  }
});

test("F37: a Java app named like data gives the finding, with its manifest as the evidence", () => {
  const jar = file("photo.jpg", "zip", archive([{ name: "META-INF/MANIFEST.MF", folder: false, encrypted: false }], { package: "java-archive" }));
  assert.deepEqual(detectFileNameMismatch(jar).reasons, [
    'Its name ends in ".jpg", which is an image, but it holds a Java app\'s manifest (META-INF/MANIFEST.MF).',
    "WebSentinel read the archive's list of files. It didn't run the file or check what it does."
  ]);
  // Named as what it is, or another package: nothing.
  assert.equal(detectFileNameMismatch(file("app.jar", "zip", archive([], { package: "java-archive" }))), null);
  assert.equal(detectFileNameMismatch(file("report.docx", "zip", archive([], { package: "word-document" }))), null);
});

// Decision 0049 §3.1, §3.2.
import { detectHiddenArchive } from "../extension/detection/hidden-archive-rule.js";

test("F37: an archive after a data file's own data is a Low finding; after a program, it isn't", () => {
  const hidden = (kind, hiddenAfter) => file("holiday.jpg", kind, archive([{ name: "a.txt", folder: false, encrypted: false }], { hiddenAfter }));
  assert.deepEqual(detectHiddenArchive(hidden("jpeg", 226)), {
    type: "hidden-archive",
    severity: "low",
    score: 10,
    reasons: ["It starts the way a JPEG image does, and holds a ZIP archive after its first 226 bytes.", ARCHIVE_READ_REASON],
    count: 1
  });
  assert.match(detectHiddenArchive(hidden("text", 1234)).reasons[0], /a text file does, and holds a ZIP archive after its first 1,234 bytes\./);
  for (const reason of detectHiddenArchive(hidden("pdf", 9)).reasons) assert.doesNotMatch(reason, BANNED, reason);
  // A program, an unrecognised start, or a ZIP from byte 0: no finding.
  for (const [kind, after] of [["mac-program", 300], ["windows-program", 300], [null, 300], ["zip", 0], ["jpeg", 0]]) {
    assert.equal(detectHiddenArchive(hidden(kind, after)), null, `${kind} ${after}`);
  }
});

test("F37: a DMG named like a document ends the way one does; an Android app named like an image holds its code", () => {
  assert.deepEqual(detectFileNameMismatch(file("manual.pdf", "dmg-image")).reasons, [
    'Its name ends in ".pdf", which is a document, but it ends the way a macOS disk image (DMG) does.',
    "WebSentinel read the file's last bytes. It didn't run the file or check what it does."
  ]);
  assert.deepEqual(detectFileNameMismatch(file("photo.jpg", "zip", archive([], { package: "android-app" }))).reasons, [
    'Its name ends in ".jpg", which is an image, but it holds an Android app\'s manifest and code (AndroidManifest.xml, classes.dex).',
    "WebSentinel read the archive's list of files. It didn't run the file or check what it does."
  ]);
  assert.equal(detectFileNameMismatch(file("game.apk", "zip", archive([], { package: "android-app" }))), null);
});

// Decision 0049 §3.2a (flag F38).
test("F38: the last reason names the part of the file the evidence came from", () => {
  const lastReason = (observation) => detectFileNameMismatch(observation).reasons.at(-1);
  // The first bytes, as decision 0047 had it: for a kind known by its start,
  // and for a double extension, whose evidence is the name, whatever the kind.
  assert.equal(FILE_READ_REASON, "WebSentinel read the file's first bytes. It didn't run the file or check what it does.");
  assert.equal(lastReason(file("invoice.pdf", "windows-program")), FILE_READ_REASON);
  assert.equal(lastReason(file("disk.pdf", "vhd-image")), FILE_READ_REASON);
  assert.equal(lastReason(file("report.pdf.exe", "dmg-image")), FILE_READ_REASON);
  // The last bytes, for a kind known by its end.
  assert.equal(lastReason(file("disk.pdf", "vhd-footer")), "WebSentinel read the file's last bytes. It didn't run the file or check what it does.");
  // Both parts, when the file's bytes and an app's list of files are both evidence.
  const manifest = [{ name: "META-INF/MANIFEST.MF", folder: false, encrypted: false }];
  const jarAfterProgram = file("photo.jpg", "windows-program", archive(manifest, { hiddenAfter: 4096, package: "java-archive" }));
  assert.deepEqual(detectFileNameMismatch(jarAfterProgram).reasons, [
    'Its name ends in ".jpg", which is an image, but it starts the way a Windows program does.',
    'Its name ends in ".jpg", which is an image, but it holds a Java app\'s manifest (META-INF/MANIFEST.MF).',
    "WebSentinel read the file's first bytes and the archive's list of files. It didn't run the file or check what it does."
  ]);
  const apkAfterDmg = file("manual.pdf", "dmg-image", archive([], { hiddenAfter: 100, package: "android-app" }));
  assert.equal(lastReason(apkAfterDmg), "WebSentinel read the file's last bytes and the archive's list of files. It didn't run the file or check what it does.");
  for (const observation of [jarAfterProgram, apkAfterDmg, file("disk.pdf", "vhd-footer")]) {
    for (const reason of detectFileNameMismatch(observation).reasons) assert.doesNotMatch(reason, BANNED, reason);
  }
});
