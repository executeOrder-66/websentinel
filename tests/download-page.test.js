// Regression test over tests/fixtures/download-page.html's cases, which
// live in tests/fixtures/download-cases.js so the page and this test read
// the same definitions (decision 0012 §7).
//
// Each case becomes the DownloadItem the browser should report for it (the
// link's address, and the saved name from its download attribute), and runs
// through the worker's reading of a download and the rule. What Brave
// really reports is the Brave check's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { observeDownload } from "../extension/downloads/download-watch.js";
import { detectDownloadTypeMismatch } from "../extension/detection/download-type-mismatch-rule.js";
import { categoryOf, RISKY_CATEGORIES } from "../extension/detection/file-types.js";

const FIXTURES = new URL("./fixtures/", import.meta.url);
const html = readFileSync(new URL("download-page.html", FIXTURES), "utf8");
const context = vm.createContext({});
vm.runInContext(readFileSync(new URL("download-cases.js", FIXTURES), "utf8"), context);
const DOWNLOAD_CASES = JSON.parse(JSON.stringify(vm.runInContext("DOWNLOAD_CASES", context)));

const SIGNALS = {
  address: /^The download's address ends in /,
  double: /^The file that arrived ends in .*before it makes it look like/
};

test("the page loads the cases before its own script, and every served file is plain text", () => {
  assert.ok(html.indexOf('src="download-cases.js"') < html.indexOf("const SECTION ="));
  for (const name of readdirSync(new URL("files/", FIXTURES))) {
    const extension = name.includes(".") ? name.split(".").pop() : null;
    assert.ok(!RISKY_CATEGORIES.has(categoryOf(extension)), `files/${name} has a program's extension`);
    assert.match(readFileSync(new URL(`files/${name}`, FIXTURES), "utf8"), /^WebSentinel download fixture: [^\n]*\n$/);
  }
});

// The page scan's own link rule (download-indicator-link) reads the
// double-extension case's download attribute, so the page says to expect it.
test("the page says its scan also shows the link rule's finding", () => {
  assert.ok(DOWNLOAD_CASES.some((spec) => spec.saveAs === "report.pdf.exe"));
  assert.match(html, /"Download with a misleading file name"/);
});

test("the cases cover each signal, a risky file with no promise, and a control", () => {
  const ids = DOWNLOAD_CASES.map((spec) => spec.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, ["address", "double", "no-promise", "kept"]);
  for (const spec of DOWNLOAD_CASES) {
    assert.ok(readdirSync(new URL("files/", FIXTURES)).includes(spec.href.replace("files/", "")), spec.href);
  }
});

for (const spec of DOWNLOAD_CASES) {
  test(`case "${spec.id}": ${spec.expect.join(" and ") || "no finding"}`, () => {
    const item = { url: `http://localhost:8000/${spec.href}`, filename: `/home/someone/Downloads/${spec.saveAs}` };
    const finding = detectDownloadTypeMismatch(observeDownload(item));

    if (spec.expect.length === 0) {
      assert.equal(finding, null);
      return;
    }
    assert.equal(finding.severity, "medium");
    const evidence = finding.reasons.slice(0, -1);
    assert.equal(evidence.length, spec.expect.length);
    spec.expect.forEach((kind, index) => assert.match(evidence[index], SIGNALS[kind]));
  });
}

// Decision 0050 §3.2 (6b): step 3 quotes the popup's own line, built from
// presentation.js, so it can't go stale again (decision 0046 §7 found it
// had); step 2 doesn't promise a prompt.
test("the page's step 3 is the popup's line, and step 2 allows for no prompt", () => {
  const presentation = vm.createContext({});
  vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
  const popupLine = `On. ${vm.runInContext("describeDownloadChecks(0, 0)", presentation)}`;
  const text = html.replace(/\s+/g, " ");
  const quoted = text.match(/Open the popup: Downloads should say "([^"]+)"/);
  assert.ok(quoted, "step 3");
  assert.equal(quoted[1], popupLine);
  assert.match(text, /If Brave asks, the popup closes: note what its prompt says, and allow it\. It doesn't ask again after WebSentinel gave the permission back/);
});

// Decision 0051 §3.2: the switch is in the popup, and the page quotes the
// popup's "Off" line as downloads-line.js has it.
test("the page turns the checks on and off from the popup, and quotes its Off line", () => {
  const text = html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
  const source = readFileSync(new URL("../extension/popup/downloads-line.js", import.meta.url), "utf8");
  const off = /\boff: "([^"]+)"/.exec(source)[1];
  assert.match(text, /Open WebSentinel's popup\. Under "Downloads", press Turn on download checks/);
  assert.ok(text.includes(`in the popup's Downloads section, press Turn off download checks. It should say "${off}"`));
  assert.doesNotMatch(text, /Settings button/);
});
