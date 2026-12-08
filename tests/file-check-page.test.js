// Regression test over tests/fixtures/file-check-page.html's cases, which
// live in tests/fixtures/file-check-cases.js so the page and this test read
// the same definitions (decision 0047 §7).
//
// Each case's bytes are built as the page builds them, put in a File, and
// run through the file check's reader and rules. What Brave shows is the
// Brave check's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { readFileObservation } from "../extension/file-check/file-reader.js";
import { collectFileFindings } from "../extension/detection/file-findings.js";
import { FILE_KINDS } from "../extension/detection/file-kinds.js";
import { categoryOf, RISKY_CATEGORIES } from "../extension/detection/file-types.js";

const FIXTURES = new URL("./fixtures/", import.meta.url);
const html = readFileSync(new URL("file-check-page.html", FIXTURES), "utf8");
const context = vm.createContext({ TextEncoder });
vm.runInContext(readFileSync(new URL("file-check-cases.js", FIXTURES), "utf8"), context);
const CASES = vm.runInContext("FILE_CHECK_CASES", context);

const presentation = vm.createContext({});
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const label = (type) => vm.runInContext(`describeFindingType(${JSON.stringify(type)})`, presentation);

test("the page loads the cases before its own script", () => {
  assert.ok(html.indexOf('src="file-check-cases.js"') < html.indexOf("for (const spec of FILE_CHECK_CASES)"));
});

test("decision 0047 §7's six cases, §4.3a's video, decision 0048's six and decision 0049's four, each saved under its own name that isn't a program's", () => {
  assert.deepEqual(
    [...CASES.map((spec) => spec.id)],
    [
      "program-named-pdf", "plain-pdf", "misleading-name-in-archive", "password-flag", "macro-project", "plain-archive", "mp4-family-video",
      "disk-image-named-pdf", "script-named-pdf", "java-app-named-jpg", "rar5", "matroska", "text",
      "photo-with-archive", "disk-image-trailer-named-pdf", "android-app-named-jpg", "aac"
    ]
  );
  assert.equal(new Set(CASES.map((spec) => spec.name)).size, CASES.length);
  for (const spec of CASES) {
    const extension = spec.name.split(".").pop();
    assert.ok(!RISKY_CATEGORIES.has(categoryOf(extension)), spec.name);
  }
});

for (const spec of CASES) {
  test(`case "${spec.id}": ${spec.findings.join(" and ") || "no finding"}`, async () => {
    const bytes = new Uint8Array(spec.build());
    const observation = await readFileObservation(new File([bytes], spec.name));
    assert.equal(observation.kind, spec.kind);
    const findings = collectFileFindings(observation);
    assert.deepEqual(findings.map((finding) => finding.type), [...spec.findings]);

    // What the page says to expect is what the file check says.
    const kindLine = spec.kind
      ? `It ${FILE_KINDS[spec.kind].end ? "ends" : "starts"} the way ${FILE_KINDS[spec.kind].words} does.`
      : "WebSentinel doesn't recognise how it starts.";
    assert.equal(spec.shows[0], kindLine);
    for (const finding of findings) {
      const severity = `${finding.severity[0].toUpperCase()}${finding.severity.slice(1)}`;
      assert.ok(spec.shows.includes(`${label(finding.type)} (${severity})`), `${spec.id}: ${finding.type}`);
    }
    // "File doesn't match its name" says which part of the file it read
    // (decision 0049 §3.2a, flag F38), and the page shows that sentence too.
    for (const finding of findings.filter((item) => item.type === "file-name-mismatch")) {
      assert.ok(spec.shows.includes(finding.reasons.at(-1)), `${spec.id}: ${finding.reasons.at(-1)}`);
    }
    if (findings.length === 0) assert.ok(spec.shows.includes("WebSentinel found nothing to report about this file. That doesn't mean it's safe."));
  });
}

test("the fixture's ZIPs are what a ZIP tool would read: every name listed, the CRCs right", async () => {
  const { crc32 } = await import("./helpers/zip-bytes.js");
  const spec = CASES.find((item) => item.id === "misleading-name-in-archive");
  const observation = await readFileObservation(new File([new Uint8Array(spec.build())], spec.name));
  assert.deepEqual(observation.archive.entries.map((entry) => entry.name), ["photos/", "photos/beach.jpg", "photos/invoice.pdf.exe"]);
  // Both writers agree on the CRC-32 of the same bytes.
  const sample = new TextEncoder().encode("WebSentinel");
  assert.equal(vm.runInContext("fixtureCrc32", context)(sample), crc32(sample));
});

test("decision 0049's photo says where its archive starts", async () => {
  const spec = CASES.find((item) => item.id === "photo-with-archive");
  const observation = await readFileObservation(new File([new Uint8Array(spec.build())], spec.name));
  assert.equal(observation.archive.hiddenAfter, 256);
  assert.ok(spec.shows.includes("It holds a ZIP archive after its first 256 bytes."));
});
