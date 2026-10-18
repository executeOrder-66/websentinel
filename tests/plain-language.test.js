// Tests for decision 0008's wording that the rule and page tests don't
// already cover: element words, file kinds, the context lines, and the
// score explanation's numbers.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { describeElement } from "../extension/detection/element-words.js";
import { describeFileKind } from "../extension/detection/download-indicator-rule.js";
import { getSeverityWeight } from "../extension/risk/risk-engine.js";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const presentation = vm.createContext({});
vm.runInContext(readFileSync(path.join(EXTENSION_ROOT, "popup/presentation.js"), "utf8"), presentation);
const read = (code) => JSON.parse(JSON.stringify(vm.runInContext(code, presentation)));

test("tags become everyday words, never a bare tag name", () => {
  const cases = {
    a: "a link",
    BUTTON: "a button",
    input: "a form field",
    textarea: "a form field",
    img: "an image",
    svg: "an image",
    video: "a video or audio player",
    iframe: "an embedded frame",
    p: "some text",
    h2: "some text",
    section: "a part of the page",
    div: "a part of the page",
    body: "the page itself",
    "my-widget": "a part of the page"
  };
  for (const [tag, words] of Object.entries(cases)) {
    assert.equal(describeElement(tag), words, tag);
  }
});

// Decision 0008 §5: on Pirate Bay the panel said "its path ends in .php".
test("only real kinds of file have a file kind; page addresses don't", () => {
  assert.equal(describeFileKind("zip"), "an archive");
  assert.equal(describeFileKind("EXE"), "a program or installer");
  assert.equal(describeFileKind("pdf"), "a document");
  for (const extension of ["php", "html", "htm", "aspx", "jsp", "", null, undefined, 7]) {
    assert.equal(describeFileKind(extension), null, String(extension));
  }
});

test("every finding type has a name and a context line, and no context line judges", () => {
  const labels = read("FINDING_TYPE_LABELS");
  const context = read("FINDING_CONTEXT");

  assert.deepEqual(Object.keys(context).sort(), Object.keys(labels).sort());
  for (const [type, line] of Object.entries(context)) {
    assert.doesNotMatch(line, /\b(malicious|dangerous|unsafe|scam|attack|is phishing)\b/i, type);
    assert.match(line, /\b(can|could|may|some|common)\b/i, `${type} says what a pattern can be, not what this one is`);
  }
});

test("the report's score explanation states the risk engine's own weights", () => {
  const source = readFileSync(path.join(EXTENSION_ROOT, "report/report.js"), "utf8");
  const explanation = /const SCORE_EXPLANATION =\s*([\s\S]*?);\n/.exec(source)[1];

  for (const [severity, label] of [["low", "Low"], ["medium", "Medium"], ["high", "High"]]) {
    assert.ok(explanation.includes(`${label} ${getSeverityWeight(severity)}`), `${label} ${getSeverityWeight(severity)}`);
  }
});

test("the count lines read naturally", () => {
  assert.equal(vm.runInContext('describeFindingCountLine({ type: "x", count: 1 })', presentation), "Found on 1 part of this page.");
  assert.equal(vm.runInContext('describeFindingCountLine({ type: "x", count: 3 })', presentation), "Found on 3 parts of this page.");
  assert.equal(vm.runInContext('describeFindingCountLine({ type: "new-tab-after-press", count: 2 })', presentation), "Seen for 2 new tabs.");
  assert.equal(
    vm.runInContext("describeCounts({ elements: 300, links: 42, buttons: 1, forms: 13, iframes: 1 })", presentation),
    "Checked 300 parts of the page, including 42 links, 1 button, 13 forms and 1 embedded frame."
  );
});

import { loadScannerScripts, evaluate } from "./helpers/content-script-sandbox.js";

test("the address heuristics name their evidence", () => {
  const sandbox = loadScannerScripts({ location: new URL("https://site.example/"), document: undefined });
  const reasons = (href) => evaluate(sandbox, `analyzeUrl(new URL(${JSON.stringify(href)})).map((signal) => signal.reason)`);

  assert.deepEqual(reasons("https://192.0.2.10:8443/"), [
    "The link goes to a numeric address (192.0.2.10) instead of a named site.",
    "The address names a port (8443), which ordinary site addresses usually don't."
  ]);
  const long = `${"a".repeat(60)}.example`;
  assert.deepEqual(reasons(`https://${long}/`), [`The site name is unusually long (${long.length} characters).`]);
  assert.deepEqual(reasons("https://a.b.c.d.e.example/"), ["The site name has 6 dot-separated parts."]);
  assert.deepEqual(reasons("https://xn--80ak6aa92e.com/"), [
    'The site name is spelled with a special encoding (it contains "xn--"), which can make it look like a different site.'
  ]);
  assert.deepEqual(reasons("mailto:a@example.com"), ['The link isn\'t an ordinary web address: it starts with "mailto:".']);
});
