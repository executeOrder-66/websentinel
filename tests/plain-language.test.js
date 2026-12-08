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
import { preparePageText } from "../extension/models/page-text.js";
import { SCAN_SENTENCES } from "../extension/dashboard/report-builders.js";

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

// Decision 0047 §4.4: the file check's findings have their own table, which
// the activity record and the reports don't read, under the same rules.
test("every file check finding has a name and a context line, under the same rules, and only there", () => {
  const labels = read("FILE_FINDING_TYPE_LABELS");
  const context = read("FILE_FINDING_CONTEXT");
  const pageLabels = read("FINDING_TYPE_LABELS");

  assert.deepEqual(Object.keys(labels).sort(), ["archive-name-mismatch", "archive-password", "file-name-mismatch", "hidden-archive", "office-macros"]);
  assert.deepEqual(Object.keys(context).sort(), Object.keys(labels).sort());
  for (const [type, line] of Object.entries(context)) {
    assert.ok(!Object.hasOwn(pageLabels, type), `${type} isn't a page finding's name`);
    assert.doesNotMatch(line, /\b(malicious|dangerous|unsafe|scam|attack|is phishing)\b/i, type);
    assert.match(line, /\b(can|could|may|some|common)\b/i, `${type} says what a pattern can be, not what this one is`);
    assert.equal(vm.runInContext(`describeFindingType(${JSON.stringify(type)})`, presentation), labels[type]);
    assert.equal(vm.runInContext(`describeFindingContext(${JSON.stringify(type)})`, presentation), line);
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

// Decision 0019: a page's own text on WebSentinel's pages. Each hidden
// character is built from its code point, so this file holds none raw.
const fromCode = (code) => String.fromCodePoint(code);
const shown = (name, text) => JSON.parse(JSON.stringify(presentation[name](text)));

test("a reason writes every character outside printable ASCII as its code", () => {
  assert.deepEqual(shown("showReason", `report${fromCode(0x202e)}cod.pdf.exe`), { text: "report[U+202E]cod.pdf.exe", coded: true });
  assert.deepEqual(shown("showReason", `p${fromCode(0x430)}ypal.pdf.exe`), { text: "p[U+0430]ypal.pdf.exe", coded: true });
  assert.deepEqual(shown("showReason", `${fromCode(0x1b)}[31mred.pdf.exe`), { text: "[U+001B][31mred.pdf.exe", coded: true });
  assert.deepEqual(shown("showReason", `a${fromCode(0x1f600)}b`), { text: "a[U+1F600]b", coded: true });
  assert.deepEqual(shown("showReason", `a${String.fromCharCode(0xd800)}b`), { text: "a[U+D800]b", coded: true });
  assert.deepEqual(shown("showReason", `a${fromCode(0xa0)}b`), { text: "a[U+00A0]b", coded: true });
  const plain = 'The link text says "paypal.com", but the link goes to evil.example.';
  assert.deepEqual(shown("showReason", plain), { text: plain, coded: false });
  assert.deepEqual(shown("showReason", " a\n\t  b "), { text: "a b", coded: false }, "ASCII whitespace collapses, as in the saved reports");
});

// The saved reports' preparePageText() also defangs (".", "@", "http") and
// cuts at 300; with none of those, the two must write the same.
test("a reason's codes are the saved reports' codes, for every character", () => {
  const differences = [];
  const characters = [];
  for (let code = 0; code <= 0xffff; code += 1) if (code !== 0x2e && code !== 0x40) characters.push(String.fromCharCode(code));
  for (const code of [0x1f600, 0x10ffff, 0xe0001]) characters.push(fromCode(code));
  for (const character of characters) {
    const text = `x${character}y`;
    if (presentation.showReason(text).text !== preparePageText(text)) differences.push(character.codePointAt(0).toString(16));
  }
  assert.deepEqual(differences, []);
});

test("an element's text codes only hidden and direction characters; letters of every script stay", () => {
  // The decision's measured list, then one character found in only one
  // category each: U+FFF9 (Cf), U+2029 (Zp) and U+FDD0, a noncharacter,
  // which stays unassigned (Cn) in every Unicode version.
  const hidden = [0x202e, 0x2067, 0x200f, 0x061c, 0x200b, 0x200d, 0x00ad, 0xfeff, 0x2028, 0x001b, 0xfe0f, 0x3164, 0xe000, 0xfff9, 0x2029, 0xfdd0];
  for (const code of hidden) {
    const expected = `[U+${code.toString(16).toUpperCase().padStart(4, "0")}]`;
    assert.deepEqual(shown("showElementText", `a${fromCode(code)}b`), { text: `a${expected}b`, coded: true }, expected);
  }
  assert.deepEqual(shown("showElementText", `a${String.fromCharCode(0xd800)}b`), { text: "a[U+D800]b", coded: true });
  for (const code of [0x0430, 0x8acb, 0x05d0, 0x00e9, 0x00a0, 0x3000]) {
    const text = `a${fromCode(code)}b`;
    assert.deepEqual(shown("showElementText", text), { text, coded: false }, code.toString(16));
  }
  assert.deepEqual(shown("showElementText", "Title\n   Subtitle"), { text: "Title Subtitle", coded: false }, "a line break isn't a code");
  assert.deepEqual(shown("showElementText", `Get the re${fromCode(0x202e)}port${fromCode(0x200b)}`), {
    text: "Get the re[U+202E]port[U+200B]",
    coded: true
  });
});

test("the reasons' note is the saved reports' own sentence", () => {
  const note = vm.runInContext("REASON_CODES_NOTE", presentation);
  assert.ok(SCAN_SENTENCES.pageTextCodes.startsWith(`${note} `));
});

// Decision 0027, F2: the headline's plain-text form had no caller and was
// removed; the badge form stays.
test("presentation.js has no describeHeadline(), and headlineParts() still gives the badge and the score", () => {
  assert.equal(vm.runInContext("typeof describeHeadline", presentation), "undefined");
  assert.deepEqual(read('headlineParts([{ severity: "low" }, { severity: "high" }], 50)'), { severity: "high", text: "Risk score: 50/100." });
  assert.deepEqual(read("headlineParts([], 0)"), { severity: null, text: "Risk score: 0/100." });
});
