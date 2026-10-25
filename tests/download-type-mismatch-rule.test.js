// Tests for extension/detection/download-type-mismatch-rule.js (decision
// 0012; Lesson 10.13.2 §5) and the shared table in file-types.js.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectDownloadTypeMismatch, DOWNLOAD_PRESS_WINDOW_MS } from "../extension/detection/download-type-mismatch-rule.js";
import { getSeverityWeight } from "../extension/risk/risk-engine.js";

const NOT_CHECKED = "WebSentinel didn't open the file or check what it does.";
const seen = (addressExtension, fileExtension, innerExtension = null, press) => ({ addressExtension, fileExtension, innerExtension, press });

test("an address that ended like a video, and a program arrived: medium, with the evidence", () => {
  assert.deepEqual(detectDownloadTypeMismatch(seen("mp4", "exe")), {
    type: "download-type-mismatch",
    severity: "medium",
    score: getSeverityWeight("medium"),
    reasons: [
      'The download\'s address ends in ".mp4", which is an audio or video file, but the file that arrived ends in ".exe", which is a program or installer.',
      NOT_CHECKED
    ],
    count: 1
  });
});

test("a double extension on the file that arrived", () => {
  assert.deepEqual(detectDownloadTypeMismatch(seen(null, "exe", "pdf")).reasons, [
    'The file that arrived ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.',
    NOT_CHECKED
  ]);
});

test("both signals give both reasons, in one finding", () => {
  const finding = detectDownloadTypeMismatch(seen("zip", "scr", "jpg"));
  assert.equal(finding.reasons.length, 3);
  assert.match(finding.reasons[0], /address ends in "\.zip", which is an archive/);
  assert.match(finding.reasons[1], /"\.jpg" before it makes it look like an image/);
});

test("no promise, a promise kept, or a file that runs nothing: no finding", () => {
  const quiet = [
    seen(null, "exe"), // a link to /download?id=7 (Lesson 10.13.2's T26)
    seen("exe", "exe"),
    seen("php", "exe"), // a web-page address isn't in the table
    seen("jpg", "jpg"),
    seen("mp4", "pdf"),
    seen("pdf", "zip", "pdf"),
    seen(null, "pdf", "exe"), // report.exe.pdf is a document
    seen(null, "exe", "msi"), // two program extensions promise nothing else
    seen("bat", "exe", "lnk"),
    seen(null, null, null)
  ];
  for (const observation of quiet) {
    assert.equal(detectDownloadTypeMismatch(observation), null, JSON.stringify(observation));
  }
});

test("each risky category against each promise category", () => {
  for (const file of ["exe", "bat", "lnk", "iso"]) {
    for (const address of ["zip", "pdf", "png", "mp3"]) {
      assert.equal(detectDownloadTypeMismatch(seen(address, file))?.severity, "medium", `${address} -> ${file}`);
    }
  }
});

test("only extensions the table lists count, so a page or a server can't put text in a reason", () => {
  for (const odd of ["constructor", "__proto__", "toString", "com", "app", "EXE", 'exe" onload="x', "", 5, undefined]) {
    assert.equal(detectDownloadTypeMismatch(seen("pdf", odd)), null, String(odd));
    assert.equal(detectDownloadTypeMismatch(seen(odd, "exe")), null, String(odd));
  }
  for (const observation of [null, undefined, "x", 5]) {
    assert.equal(detectDownloadTypeMismatch(observation), null);
  }
});

test("placed on a page: the press comes first, as timing", () => {
  const click = detectDownloadTypeMismatch(seen("mp4", "exe", null, { ageMs: 120, kind: "pointer", tagName: "a" }));
  assert.equal(click.reasons[0], "It started within 120 ms of a click on a link on this page.");
  assert.equal(click.reasons.at(-1), NOT_CHECKED);
  assert.doesNotMatch(click.reasons.join(" "), /because|caused/i);

  const key = detectDownloadTypeMismatch(seen("mp4", "exe", null, { ageMs: 40, kind: "key", tagName: "body" }));
  assert.equal(key.reasons[0], "It started within 40 ms of a key press on this page.");

  const text = detectDownloadTypeMismatch(seen("mp4", "exe", null, { ageMs: 40, kind: "pointer", tagName: "span" }));
  assert.equal(text.reasons[0], "It started within 40 ms of a click on some text on this page.");
});

test("a press outside the window, or off-shape, adds no line", () => {
  assert.equal(DOWNLOAD_PRESS_WINDOW_MS, 5000);
  assert.equal(detectDownloadTypeMismatch(seen("mp4", "exe", null, { ageMs: 5000, kind: "pointer", tagName: "a" })).reasons.length, 3);
  for (const press of [{ ageMs: 5001, kind: "pointer", tagName: "a" }, { ageMs: -1, kind: "key" }, { ageMs: 1.5, kind: "key" }, "a", null]) {
    assert.equal(detectDownloadTypeMismatch(seen("mp4", "exe", null, press)).reasons.length, 2, JSON.stringify(press));
  }
});

test("no reason judges the file or the page", () => {
  const reasons = [
    ...detectDownloadTypeMismatch(seen("mp4", "exe", "pdf", { ageMs: 1, kind: "pointer", tagName: "a" })).reasons,
    ...detectDownloadTypeMismatch(seen("zip", "lnk", "docx")).reasons
  ];
  for (const reason of reasons) {
    assert.doesNotMatch(reason, /malicious|virus|malware|dangerous|unsafe|\bsafe\b|trying|attempt|steal|hack|phish|scam|trick|fake|harm|threat|attack|intend/i, reason);
  }
});
