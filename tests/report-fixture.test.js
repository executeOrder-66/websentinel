// Regression test over tests/fixtures/report-page.html (decision 0014 §7).
// Runs the real scanner files, collectFindings() and the risk engine over
// the page, builds what the worker records for the page's steps (one scan,
// then inspections of the link and the button), builds the reports, and
// checks them against the text the page shows. If one changes, change both.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScannerScripts, evaluate, parseElements, fakeDocument } from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";
import { buildScanRecord } from "../extension/storage/scan-store.js";
import { eventsForScan, eventsForInspection } from "../extension/activity/activity-record.js";
import { buildReportPreview } from "../extension/dashboard/report-preview.js";

const PAGE_URL = "http://localhost:8000/report-page.html";
const html = readFileSync(new URL("./fixtures/report-page.html", import.meta.url), "utf8");
const anchors = parseElements(html, "a");
const controls = parseElements(html, "button").map((button) => ({ ...button, tag: "button", type: "button" }));

const sandbox = loadScannerScripts({ location: new URL(PAGE_URL), document: fakeDocument({ url: PAGE_URL, anchors, controls }) });
const observations = evaluate(sandbox, "scanPage()");
const findings = collectFindings(observations);
const record = buildScanRecord({ observations, findings, risk: calculateRisk(findings), scannedAt: 1 });

// The sandbox's "*" query holds only the elements it was given, so its
// element count isn't the browser's. The browser counts every element, which
// on these pages is every start tag: the count gave 55 for
// dashboard-page.html, the number Brave showed for it (2026-10-26).
const START_TAGS = (html.match(/<[a-zA-Z][a-zA-Z0-9-]*\b/g) ?? []).length;
record.counts.elements = START_TAGS;

const named = observations.links.find((link) => link.text === "paypal.com");
const events = [
  ...eventsForScan(record, 1000),
  ...eventsForInspection({ tagName: "a", destinationCategory: named.destination.category }, { links: [named] }, collectFindings({ page: observations.page, links: [named] }), 2000),
  ...eventsForInspection({ tagName: "button", destinationCategory: null }, { links: [] }, [], 3000)
];

const presentation = vm.createContext({ document: {} });
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const words = {
  findingLabels: vm.runInContext("FINDING_TYPE_LABELS", presentation),
  describeFindingContext: presentation.describeFindingContext,
  describeDownloadChecks: presentation.describeDownloadChecks
};
const snapshot = {
  activity: [{ tabId: 864430463, items: events.map((event) => ({ ...event })) }],
  skipped: 0,
  loadedAt: Date.UTC(2026, 9, 27, 1, 8, 9),
  downloads: { type: "download-checks", enabled: true, checked: 0, findings: [] }
};

// What Brave shows differently: the time and the tab's number.
const asOnPage = (text) =>
  text
    .replace(/^Data read: .*$/m, "Data read: (the time the dashboard read its data, in UTC)")
    .replace(/^ {2}Tab number: \d+$/m, "  Tab number: (this tab's number)")
    .replace(/^ {2}This report covers (\d+) events? from tab \d+\.$/m, "  This report covers $1 events from tab (this tab's number).");
const pageBlock = (id) => new RegExp(`<pre id="${id}">([\\s\\S]*?)</pre>`).exec(html)[1];

test("the scan: one medium finding, 3 links (the named one and the page's two in-page links), 1 button, 25/100", () => {
  assert.deepEqual(findings.map(({ type, severity }) => [type, severity]), [["text-destination-mismatch", "medium"]]);
  assert.deepEqual([record.counts.links, record.counts.buttons, record.risk.score], [3, 1, 25]);
  assert.equal(START_TAGS, 59);
  assert.equal(named.destination.category, "cross-origin");
});

test("the Tab Activity Report, as plain text, matches the page", () => {
  const preview = buildReportPreview(snapshot, { kind: "tab-activity", format: "text" }, words);
  assert.deepEqual(preview.tabs, [{ tabId: 864430463, events: 5 }]);
  assert.match(html, /The\s+Tab list shows one tab with 5 events\./);
  assert.equal(asOnPage(preview.text), pageBlock("expected-tab-report"));
});

test("the Session Activity Report starts as the page says", () => {
  const preview = buildReportPreview(snapshot, { kind: "session-activity", format: "text" }, words);
  assert.ok(asOnPage(preview.text).startsWith(pageBlock("expected-session-start")));
  assert.match(preview.text, /\nDownloads\n {2}Download checks are on\.\n {2}Download checks: On\n {2}- No download has been checked since the browser or WebSentinel last started,\n/);
});

test("the steps name the files, the sentences and the Markdown start the code makes", () => {
  for (const format of ["text", "markdown", "pdf"]) {
    const { file } = buildReportPreview(snapshot, { kind: "tab-activity", format }, words);
    assert.ok(html.includes(`<code>${file.fileName}</code>`), file.fileName);
  }
  assert.ok(buildReportPreview(snapshot, { kind: "tab-activity", format: "markdown" }, words).text.startsWith("# Tab Activity Report\n"));
  assert.match(html, /<code># Tab Activity Report<\/code>/);
  assert.match(html, /"Report text copied to the clipboard\."/);
  assert.match(html, /"The browser was asked to save the\s+report\. It saves it as it saves other downloads, so it may ask you where\."/);
  assert.match(html, /"The\s+PDF holds this same report, laid out on A4 pages\."/);
  assert.match(html, /"No download has been checked since the browser or WebSentinel last started, or the checks were\s+turned on\."/);
});
