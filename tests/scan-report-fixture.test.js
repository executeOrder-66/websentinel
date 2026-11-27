// Regression test over tests/fixtures/scan-report-page.html and its
// scan-report-cases.js (decision 0015 §7). Runs the real scanner files,
// collectFindings() and the risk engine over the page's links, stores the
// scan as the worker would, builds the Page Scan Report and checks what the
// page's steps say. If one changes, change both.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScannerScripts, evaluate, fakeDocument } from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";
import { buildScanRecord } from "../extension/storage/scan-store.js";
import { buildPageScanReport } from "../extension/dashboard/report-builders.js";
import { formatReportAsText, formatReportAsMarkdown, formatReportAsPdf } from "../extension/dashboard/report-formats.js";
import { openReport, findAll } from "./helpers/report-page.js";

const FIXTURES = new URL("./fixtures/", import.meta.url);
const PAGE_URL = "http://localhost:8000/scan-report-page.html";
const html = readFileSync(new URL("scan-report-page.html", FIXTURES), "utf8");
const casesSource = readFileSync(new URL("scan-report-cases.js", FIXTURES), "utf8");
const cases = vm.runInNewContext(`${casesSource}\nSCAN_REPORT_CASES;`);

// The links the page's script makes: href, text and download name.
const anchors = cases.map((entry) => {
  const attributes = new Map([["href", entry.href], ...(entry.download ? [["download", entry.download]] : [])]);
  return { getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null), hasAttribute: (name) => attributes.has(name), textContent: entry.text };
});
const sandbox = loadScannerScripts({ location: new URL(PAGE_URL), document: fakeDocument({ url: PAGE_URL, anchors, controls: [] }) });
const observations = evaluate(sandbox, "scanPage()");
const findings = collectFindings(observations);
const record = buildScanRecord({ observations, findings, risk: calculateRisk(findings), scannedAt: 1 });

const presentation = vm.createContext({ document: {} });
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const words = {
  findingLabels: vm.runInContext("FINDING_TYPE_LABELS", presentation),
  describeFindingContext: presentation.describeFindingContext,
  describeDownloadChecks: presentation.describeDownloadChecks
};
const report = buildPageScanReport({ scans: [{ tabId: 5, record: structuredClone(record) }], loadedAt: Date.UTC(2026, 9, 30) }, 5, words);
const text = formatReportAsText(report);

test("the scan: three medium findings, 13 misleading names, 75/100, as the page says", () => {
  assert.deepEqual(
    findings.map(({ type, severity, count }) => [type, severity, count]),
    [
      ["text-destination-mismatch", "medium", 1],
      ["download-indicator-link", "medium", 13],
      ["suspicious-url-structure", "medium", 1]
    ]
  );
  assert.equal(record.risk.score, 75);
  assert.match(html, /"Download with a misleading file name" on 13 parts of the page/);
  assert.match(html, /risk score of 75\/100/);
});

// Decision 0019: the full report page shows the same scan's names with
// their codes, and its note once.
test("the full report page: the names as codes, reading forwards, and the note, as the page says", async () => {
  const { root } = await openReport("?tab=5", { "scan:5": structuredClone(record) });
  const reasons = findAll(root, "finding-reasons").flatMap((list) => list.children.map((item) => item.textContent));
  for (const name of ["report[U+202E]cod.pdf.exe", "p[U+0430]ypal.pdf.exe", "[U+001B][31mred.pdf.exe"]) {
    assert.ok(reasons.some((reason) => reason.startsWith(`The suggested file name "${name}" ends in ".exe"`)), name);
    assert.ok(html.includes(`<code>${name}</code>`), `the page predicts ${name}`);
  }
  assert.ok(reasons.every((reason) => /^[\x20-\x7e]*$/.test(reason)), "no reason holds a raw character outside printable ASCII");
  const notes = findAll(root, "codes-note").map((node) => node.textContent);
  assert.equal(notes.length, 1);
  assert.ok(html.replace(/\s+/g, " ").includes(`one note says "${notes[0]}"`));
});

test("the saved plain text: In short, the page, the ten reasons and what's left, as the page says", () => {
  const flat = text.replace(/\n +/g, " ");
  assert.ok(flat.includes("The newest scan of this tab found 3 kinds of pattern worth a closer look. The highest level was Medium."));
  assert.ok(text.includes("Its risk score was 75 out of 100."));
  assert.ok(text.includes("  - Site: localhost:8000\n  - Connection: Not encrypted (http)\n"));
  assert.ok(text.includes("Note: 3 more reasons are shown on the full report page."));
  for (const shown of ["report[U+202E]cod[.]pdf[.]exe", "p[U+0430]ypal[.]pdf[.]exe", "[U+001B][31mred[.]pdf[.]exe", "hxxp://localhost:8000/beacon[.]png", "127[.]0[.]0[.]1"]) {
    assert.ok(text.includes(shown), shown);
    assert.ok(html.includes(`<code>${shown}</code>`), `the page names ${shown}`);
  }
  assert.match(html, /"Note: 3 more reasons are shown on the full\s+report page\."/);
  // Decision 0041: the 400-character name's reason keeps its start and its end.
  assert.match(flat, /Reason: The suggested file name "a+\.\.\.a+\[\.\]pdf\[\.\]exe" ends in "\.exe", which is a program or installer, though the "\.pdf" before it makes it look like a document\./);
  assert.match(html.replace(/\s+/g, " "), /still ends "pdf\[\.\]exe" ends in "\.exe", which is a program or installer, though the "\.pdf" before it makes it look like a document\." \(decision 0041\)/);
});

test("no format holds a link, an image, HTML, a hidden character or an address", () => {
  for (const output of [text, formatReportAsMarkdown(report), formatReportAsPdf(report)]) {
    assert.match(output, /^[\n\x20-\x7e]+$/);
    for (const raw of ["http://", "\u202E", "\u001b", "\u0430", "127.0.0.1", "evil.example", "beacon.png"]) assert.ok(!output.includes(raw), JSON.stringify(raw));
  }
  const markdown = formatReportAsMarkdown(report).replace(/\\./g, "");
  for (const pattern of [/!\[/, /\]\(/, /<img/]) assert.doesNotMatch(markdown, pattern);
});

test("the control file isn't escaped, so its image would load; the fixture files hold no raw hidden characters", () => {
  const control = readFileSync(new URL("beacon-control.md", FIXTURES), "utf8");
  assert.match(control, /^!\[control\]\(http:\/\/localhost:8000\/beacon-control\.png\)$/m);
  assert.match(html, /<code>GET \/beacon-control\.png<\/code>/);
  // Control, zero-width, direction and lookalike characters: escapes only.
  const hidden = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00a0\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u0370-\u03ff\u0400-\u04ff]/;
  for (const source of [html, casesSource, control]) assert.doesNotMatch(source, hidden, "escapes, never raw");
});
