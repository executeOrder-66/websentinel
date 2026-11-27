// Tests for extension/storage/scan-store.js's buildScanRecord(): how much a
// scan record keeps (decision 0036, flag F3). A finding keeps its first 25
// reasons, each at most 1,000 characters, and counts the ones left out.
// Every fixture page's record is its findings unchanged.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  loadScannerScripts,
  evaluate,
  parseElements,
  parseForms,
  fakeDocument,
  FakeHTMLFormElement
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";
import { buildScanRecord, MAX_REASONS_KEPT, MAX_REASON_LENGTH } from "../extension/storage/scan-store.js";
import { preparePageText } from "../extension/models/page-text.js";

const OBSERVATIONS = {
  page: { host: "files.example", protocol: "https:" },
  elementCount: 10,
  links: [],
  buttons: [],
  forms: [],
  iframes: []
};
const RISK = { score: 25, contributions: [{ type: "download-indicator-link", severity: "medium", points: 25 }] };

const finding = (reasons, extra = {}) => ({ type: "download-indicator-link", severity: "medium", score: 25, count: reasons.length, reasons, ...extra });
const record = (findings) => buildScanRecord({ observations: OBSERVATIONS, findings, risk: RISK, scannedAt: 1 });
const numbered = (n) => Array.from({ length: n }, (_, i) => `The suggested file name "file-${i + 1}.pdf.exe" ends in ".exe".`);

function deepFreeze(value) {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

test("the limits are 25 reasons and 1,000 characters", () => {
  assert.equal(MAX_REASONS_KEPT, 25);
  assert.equal(MAX_REASON_LENGTH, 1000);
});

test("a finding with more than 25 reasons keeps the first 25, in order, and counts the rest", () => {
  const [kept] = record([finding(numbered(2000))]).findings;
  assert.deepEqual(kept.reasons, numbered(25));
  assert.equal(kept.reasonsNotKept, 1975);
  assert.equal(kept.count, 2000, "the parts of the page are the finding's, unchanged");

  const [one] = record([finding(numbered(26))]).findings;
  assert.equal(one.reasons.length, 25);
  assert.equal(one.reasonsNotKept, 1);
});

test("a finding with 25 reasons or fewer is kept as it is, with no count", () => {
  for (const n of [0, 1, 24, 25]) {
    const [kept] = record([finding(numbered(n))]).findings;
    assert.deepEqual(kept.reasons, numbered(n), String(n));
    assert.equal("reasonsNotKept" in kept, false, String(n));
  }
});

// Decision 0041 (F10): shortened in the middle, keeping the first 498 and
// the last 499 characters, so a reason's explanation, which comes last, stays.
test("a reason over 1,000 characters keeps its first 498 and last 499, with three dots between; one of 1,000 is kept whole", () => {
  const whole = "a".repeat(1000);
  const over = `${"b".repeat(997)}cdef`;
  const huge = `${"s".repeat(1500000)}${"e".repeat(1500000)}`;
  const [kept] = record([finding([whole, over, huge])]).findings;
  assert.equal(kept.reasons[0], whole);
  assert.equal(kept.reasons[1], `${"b".repeat(498)}...${"b".repeat(495)}cdef`);
  assert.equal(kept.reasons[2], `${"s".repeat(498)}...${"e".repeat(499)}`);
  assert.deepEqual(kept.reasons.map((reason) => reason.length), [1000, 1000, 1000]);
  assert.equal("reasonsNotKept" in kept, false, "cutting a reason isn't leaving one out");
});

test("a long file name's reason keeps its explanation in the record, and then in the report", () => {
  const reason = `The suggested file name "${"a".repeat(3000000)}.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.`;
  const [kept] = record([finding([reason])]).findings;
  assert.equal(kept.reasons[0].length, 1000);
  assert.ok(kept.reasons[0].startsWith('The suggested file name "aaa'));
  assert.ok(kept.reasons[0].endsWith('a.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.'));
  const shown = preparePageText(kept.reasons[0]);
  assert.ok(shown.endsWith('a[.]pdf[.]exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.'));
  assert.ok(shown.startsWith('The suggested file name "aaa'));
});

// The full report page writes every character outside printable ASCII as
// its code (decision 0019): the cut adds none.
test("the cut adds only printable ASCII", () => {
  const [kept] = record([finding(["y".repeat(5000)])]).findings;
  assert.match(kept.reasons[0], /^[\x20-\x7e]+$/);
});

test("neither side of the cut splits a character written as two code units", () => {
  const face = String.fromCodePoint(0x1f600);
  // The face would straddle the start's edge: its first half is the 498th unit.
  const atStart = `${"a".repeat(497)}${face}${"b".repeat(600)}`;
  // The face ends at the start's edge: it's kept whole.
  const startWhole = `${"a".repeat(496)}${face}${"b".repeat(600)}`;
  // The face would straddle the end's edge: its second half is the end's first unit.
  const atEnd = `${"a".repeat(600)}${face}${"b".repeat(498)}`;
  // The face starts at the end's edge: it's kept whole.
  const endWhole = `${"a".repeat(600)}${face}${"b".repeat(497)}`;
  const [kept] = record([finding([atStart, startWhole, atEnd, endWhole])]).findings;
  assert.equal(kept.reasons[0], `${"a".repeat(497)}...${"b".repeat(499)}`);
  assert.equal(kept.reasons[1], `${"a".repeat(496)}${face}...${"b".repeat(499)}`);
  assert.equal(kept.reasons[2], `${"a".repeat(498)}...${"b".repeat(498)}`);
  assert.equal(kept.reasons[3], `${"a".repeat(498)}...${face}${"b".repeat(497)}`);
  assert.ok(kept.reasons.every((reason) => reason.isWellFormed()), "no lone half of a pair");
});

test("both limits together: 25 reasons, each cut", () => {
  const long = Array.from({ length: 40 }, (_, i) => `${i}`.padEnd(2000, "z"));
  const [kept] = record([finding(long)]).findings;
  assert.equal(kept.reasons.length, 25);
  assert.ok(kept.reasons.every((reason) => reason.length === 1000 && reason.indexOf("...") === 498));
  assert.ok(kept.reasons[24].startsWith("24z"));
  assert.equal(kept.reasonsNotKept, 15);
});

test("the findings passed in aren't changed", () => {
  const findings = deepFreeze([finding(numbered(30)), finding(["q".repeat(1500)])]);
  const before = JSON.stringify(findings);
  const built = record(findings);
  assert.equal(JSON.stringify(findings), before);
  assert.notEqual(built.findings, findings);
});

test("an ordinary record is the same, key for key: page, counts, findings and risk", () => {
  const findings = [
    finding(numbered(3)),
    { type: "new-tab-opener-access", severity: "low", score: 10, count: 1, reasons: ['The link opens partner.example in a new tab with rel="opener".'] }
  ];
  const built = record(findings);
  assert.equal(JSON.stringify(built.findings), JSON.stringify(findings));
  assert.deepEqual(Object.keys(built), ["scannedAt", "page", "counts", "findings", "risk"]);
  assert.equal(built.risk, RISK);
});

test("a finding without a reasons list, or something that isn't a finding, is passed on as it was", () => {
  const odd = [{ type: "x", severity: "low", count: 1 }, null, "text", { type: "y", reasons: "not a list" }];
  assert.deepEqual(record(odd).findings, odd);
  assert.equal(record(undefined).findings, undefined);
  const [kept] = record([finding([5, null, "ok"])]).findings;
  assert.deepEqual(kept.reasons, [5, null, "ok"], "only strings are cut");
});

// Decision 0036 §5: every fixture page's record keeps its findings byte for
// byte. Each page's links and forms are scanned as tests/smoke-page.test.js
// scans them; the reasons a page scan quotes come mostly from those.
const FIXTURES = readdirSync(new URL("./fixtures/", import.meta.url)).filter((name) => name.endsWith(".html"));

test("every fixture page's record keeps its findings unchanged", () => {
  assert.ok(FIXTURES.length >= 30, "the fixture folder was read");
  let reasons = 0;
  for (const name of FIXTURES) {
    const url = `http://localhost:8000/${name}`;
    const html = readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
    const { forms, controls } = parseForms(html, { baseURI: url, documentURL: url });
    const sandbox = loadScannerScripts({
      HTMLFormElement: FakeHTMLFormElement,
      location: new URL(url),
      document: fakeDocument({ url, anchors: parseElements(html, "a"), forms, controls })
    });
    const links = evaluate(sandbox, "scanLinks()");
    const scannedForms = evaluate(sandbox, "scanForms()");
    const observations = { page: { host: "localhost:8000", protocol: "http:" }, elementCount: links.length, links, buttons: [], forms: scannedForms, iframes: [] };
    const findings = collectFindings(observations);
    const built = buildScanRecord({ observations, findings, risk: calculateRisk(findings), scannedAt: 1 });
    assert.equal(JSON.stringify(built.findings), JSON.stringify(findings), name);
    reasons += findings.reduce((sum, item) => sum + item.reasons.length, 0);
  }
  assert.ok(reasons > 0, "some fixture gave reasons");
});
