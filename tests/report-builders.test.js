// Tests for extension/dashboard/report-builders.js and report-preview.js
// (decision 0014 §4 and §5): the two reports built from the dashboard's
// snapshot, the choice of report and format, and the file Save hands over.
// The expected texts below were written by hand from the events, not
// copied from the output.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { eventsForScan, eventsForInspection } from "../extension/activity/activity-record.js";
import { buildSessionActivityReport, buildTabActivityReport, listReportTabs, REPORT_SENTENCES } from "../extension/dashboard/report-builders.js";
import { formatReportAsText, formatReportAsMarkdown, formatReportAsPdf } from "../extension/dashboard/report-formats.js";
import { buildReportPreview, buildExportFile, DEFAULT_REPORT_CHOICE, PREVIEW_MESSAGES } from "../extension/dashboard/report-preview.js";
import { isReportText } from "../extension/models/report.js";
import { MAX_EVENTS_PER_TAB } from "../extension/storage/activity-store.js";

const presentation = vm.createContext({ document: {} });
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const words = {
  findingLabels: vm.runInContext("FINDING_TYPE_LABELS", presentation),
  describeFindingContext: presentation.describeFindingContext,
  describeDownloadChecks: presentation.describeDownloadChecks
};

// The dashboard fixture's steps: a scan with one finding, then the link
// (one finding) and the button (none) inspected.
const FINDING = { type: "text-destination-mismatch", severity: "medium" };
const steps = () => [
  ...eventsForScan({ counts: { elements: 55, links: 1, buttons: 1, forms: 0, iframes: 0 }, risk: { score: 25 }, findings: [FINDING] }, 1700000000001),
  ...eventsForInspection({ tagName: "a", destinationCategory: "cross-origin" }, { links: [{}] }, [FINDING], 1700000000002),
  ...eventsForInspection({ tagName: "button", destinationCategory: null }, { links: [] }, [], 1700000000003)
];
const LOADED_AT = Date.UTC(2026, 9, 27, 1, 8, 9);
const snapshotWith = (fields = {}) => ({
  activity: [{ tabId: 7, items: steps().map((event) => ({ ...event })) }],
  skipped: 0,
  reports: 1,
  loadedAt: LOADED_AT,
  downloads: { type: "download-checks", enabled: true, checked: 0, findings: [] },
  ...fields
});

// Written by hand from the events above; the 80-column wrapping was checked
// with Python's textwrap, which shares no code with the product.
const EXPECTED_SESSION = `Session Activity Report
=======================

Data read: 2026-10-27 01:08:09 UTC
The time is when the dashboard last read what WebSentinel keeps, not when
anything in this report happened.

In short
  - WebSentinel holds 1 scan and 2 inspections you asked for, in 1 tab.
  - It found 1 kind of pattern worth a closer look, 2 times in all. The highest
    level was Medium.
  - These are things worth a closer look, not proof of harm.

Scope
  WebSentinel holds 5 events from 1 tab.
  - Tabs with recorded activity: 1
  - Events held: 5
  Note: This report covers the activity record: what WebSentinel did when it was
        asked to, since the browser or WebSentinel last started. Clear activity
        and a closed tab remove events from it.

Scans and inspections
  You ran 1 scan and inspected 2 elements.
  - Scans: 1
  - Elements inspected: 2

Findings
  WebSentinel found 1 kind of pattern 2 times: 1 by a scan and 1 by an
  inspection.
  - Finding events: 2
  - From scans: 1
  - From inspections: 1
  - Link text names a different site, Medium: 2
  Note: Link text names a different site: Links that show one site and go to
        another can be used to trick people into trusting the wrong page.
  Note: A finding event is one rule result: scanning or inspecting the same
        thing twice records it twice. These counts aren't a count of problems,
        and no finding doesn't mean a page is safe.

Downloads
  Download checks are on.
  - Download checks: On
  Note: No download has been checked since the browser or WebSentinel last
        started, or the checks were turned on.
  Note: A report saved from WebSentinel isn't counted.

What this report can't say
  Note: WebSentinel keeps no page address, page title, element text, file name
        or anything typed, so this report has none.
  Note: WebSentinel records by tab, not by page, and doesn't record page loads,
        so this report can't say which pages these came from.
  Note: This report gives no advice: nothing it holds says what a page was for.
`;

const EXPECTED_TAB = `Tab Activity Report
===================

Data read: 2026-10-27 01:08:09 UTC
The time is when the dashboard last read what WebSentinel keeps, not when
anything in this report happened.

In short
  - In this tab you ran 1 scan and inspected 2 elements.
  - The newest scan's risk score was 25 out of 100.
  - WebSentinel found 1 kind of pattern worth a closer look, 2 times in all. The
    highest level was Medium.
  - These are things worth a closer look, not proof of harm.

Scope
  This report covers 5 events from tab 7.
  - Tab number: 7
  - Events in this report: 5
  Note: A tab's events can come from more than one page, and no page address is
        kept.

Scan
  The newest scan checked 55 parts of the page, including 1 link, 1 button, 0
  forms and 0 embedded frames.
  - Scans: 1
  - Parts of the page in the newest scan: 55
  - Links in the newest scan: 1
  - Buttons in the newest scan: 1
  - Forms in the newest scan: 0
  - Embedded frames in the newest scan: 0
  - Risk score of the newest scan, out of 100: 25
  Note: The risk score is the one the popup showed for the newest scan, from
        that scan's findings. Their reasons are in that scan's full report,
        which opens from the popup.

Inspections
  You inspected 2 elements: 1 button and 1 link. One of them goes to a different
  site.
  - Elements inspected: 2
  - Inspected as: Button: 1
  - Inspected as: Link: 1
  - Destination: A different site: 1
  - Destination: No destination: 1

Findings
  WebSentinel found 1 kind of pattern 2 times: 1 by a scan and 1 by an
  inspection.
  - Finding events: 2
  - From scans: 1
  - From inspections: 1
  - Link text names a different site, Medium: 2
  Note: Link text names a different site: Links that show one site and go to
        another can be used to trick people into trusting the wrong page.
  Note: A finding event is one rule result: scanning or inspecting the same
        thing twice records it twice. These counts aren't a count of problems,
        and no finding doesn't mean a page is safe.

What this report can't say
  Note: WebSentinel keeps no page address, page title, element text, file name
        or anything typed, so this report has none.
  Note: WebSentinel records by tab, not by page, and doesn't record page loads,
        so this report can't say which pages these came from.
  Note: This report gives no advice: nothing it holds says what a page was for.
`;

test("the Session Activity Report, as plain text", () => {
  assert.equal(formatReportAsText(buildSessionActivityReport(snapshotWith(), words)), EXPECTED_SESSION);
});

test("the Tab Activity Report, as plain text", () => {
  assert.equal(formatReportAsText(buildTabActivityReport(snapshotWith(), 7, words)), EXPECTED_TAB);
});

test("Downloads: couldn't be read, off, and on with findings by name and level", () => {
  const downloads = (reply) => buildSessionActivityReport(snapshotWith({ downloads: reply }), words).sections.find((section) => section.id === "downloads");
  assert.deepEqual(downloads(null).facts, [{ label: "Download checks", value: "Couldn't be read" }]);
  assert.deepEqual(downloads(null).summary, [REPORT_SENTENCES.downloadsUnread]);
  assert.deepEqual(downloads({ type: "download-checks", enabled: false }).facts, [{ label: "Download checks", value: "Off" }]);
  assert.deepEqual(downloads({ type: "download-checks", enabled: false }).summary, [REPORT_SENTENCES.downloadsOff]);

  const mismatch = { type: "download-type-mismatch", severity: "medium", reasons: ["Anything"], score: 25 };
  const on = downloads({ type: "download-checks", enabled: true, checked: 3, findings: [{ id: 1, finding: mismatch }, { id: 2, finding: mismatch }] });
  assert.deepEqual(on.facts, [
    { label: "Download checks", value: "On" },
    { label: "Downloaded file doesn't match its name or address, Medium", value: 2 }
  ]);
  assert.deepEqual(on.notes, ["Checked 3 downloads since the browser or WebSentinel last started, or the checks were turned on.", REPORT_SENTENCES.exportNotCounted]);
  assert.deepEqual(on.summary, ["Download checks are on. Download checks flagged 2 files that didn't match their name or address."]);

  // The level comes from the severity table, like every stored label.
  const levels = downloads({ type: "download-checks", enabled: true, checked: 2, findings: [{ finding: { ...mismatch, severity: "high" } }, { finding: { type: "x", severity: "<b>" } }] });
  assert.deepEqual(levels.facts.slice(1), [
    { label: "Downloaded file doesn't match its name or address, High", value: 1 },
    { label: "Other finding type, Other level", value: 1 }
  ]);
});

test("an empty record, a missing count, a full tab and unrecognised entries are said as such", () => {
  const empty = buildSessionActivityReport(snapshotWith({ activity: [] }), words);
  assert.deepEqual(empty.sections.find((section) => section.id === "findings").summary, [REPORT_SENTENCES.noFinding]);
  assert.deepEqual(empty.sections.find((section) => section.id === "findings").notes, []);
  assert.deepEqual(empty.sections[0].summary, [REPORT_SENTENCES.emptyRecord, REPORT_SENTENCES.noFinding], "In short, with nothing to call a closer look");

  const missing = [{ type: "scan-completed", level: "routine", timestamp: 5, details: { linkCount: 2 } }, { type: "no-such-type" }];
  const tab = buildTabActivityReport(snapshotWith({ activity: [{ tabId: 3, items: missing }], skipped: 2 }), 3, words);
  const scan = tab.sections.find((section) => section.id === "scan").facts;
  assert.deepEqual(scan.find((fact) => fact.label === "Parts of the page in the newest scan").value, "Not recorded");
  assert.deepEqual(scan.find((fact) => fact.label === "Risk score of the newest scan, out of 100").value, "Not recorded");
  assert.equal(scan.find((fact) => fact.label === "Links in the newest scan").value, 2);
  assert.deepEqual(tab.sections.find((section) => section.id === "scan").summary, [REPORT_SENTENCES.scanCountsMissing]);
  assert.deepEqual(tab.sections.find((section) => section.id === "scope").facts.at(-1), { label: "Stored entries not recognised in this tab", value: 1 });
  assert.deepEqual(tab.sections.find((section) => section.id === "inspections").summary, [REPORT_SENTENCES.noInspection]);
  assert.deepEqual(tab.sections.find((section) => section.id === "findings").summary, [REPORT_SENTENCES.noFindingTab]);
  assert.deepEqual(tab.sections[0].summary, ["In this tab you ran 1 scan and inspected 0 elements.", REPORT_SENTENCES.noFindingTab], "no score sentence without a score");

  const session = buildSessionActivityReport(snapshotWith({ activity: [{ tabId: 3, items: missing }], skipped: 2 }), words);
  assert.deepEqual(session.sections.find((section) => section.id === "scope").facts.at(-1), { label: "Stored entries not recognised", value: 3 });

  const full = Array.from({ length: MAX_EVENTS_PER_TAB }, () => steps()[0]);
  const fullTab = buildTabActivityReport(snapshotWith({ activity: [{ tabId: 4, items: full }] }), 4, words);
  assert.deepEqual(fullTab.sections.find((section) => section.id === "scope").notes, [REPORT_SENTENCES.tabScope, REPORT_SENTENCES.tabFull]);
  const notFull = buildTabActivityReport(snapshotWith({ activity: [{ tabId: 4, items: full.slice(1) }] }), 4, words);
  assert.deepEqual(notFull.sections.find((section) => section.id === "scope").notes, [REPORT_SENTENCES.tabScope]);
});

// Decision 0014 §4a: the Inspections summary counts only what goes to a
// different site, and never says "none": a destination WebSentinel
// couldn't read may be one.
test("the Inspections summary: one element, all of them, some, and none to a different site", () => {
  const inspected = (...destinations) =>
    destinations.flatMap((destinationCategory, index) =>
      eventsForInspection({ tagName: destinationCategory === null ? "button" : "a", destinationCategory }, { links: [] }, [], 1700000000100 + index)
    );
  const summaryOf = (items) =>
    buildTabActivityReport(snapshotWith({ activity: [{ tabId: 2, items }] }), 2, words).sections.find((section) => section.id === "inspections").summary[0];
  assert.equal(summaryOf(inspected("cross-origin")), "You inspected 1 element: 1 link. It goes to a different site.");
  assert.equal(summaryOf(inspected("cross-origin", "cross-origin")), "You inspected 2 elements: 2 links. All of them go to a different site.");
  assert.equal(summaryOf(inspected("cross-origin", "same-origin", null)), "You inspected 3 elements: 2 links and 1 button. One of them goes to a different site.");
  assert.equal(summaryOf(inspected(null)), "You inspected 1 element: 1 button.");
  assert.equal(summaryOf(inspected("invalid", null)), "You inspected 2 elements: 1 button and 1 link.");
});

test("no event time reaches a report: only when the data was read", () => {
  const report = buildSessionActivityReport(snapshotWith(), words);
  const json = JSON.stringify(report);
  for (const time of ["1700000000001", "1700000000002", "1700000000003", "2023-11-14"]) assert.ok(!json.includes(time), time);
  assert.equal(report.generatedAt, LOADED_AT);
  assert.equal(buildSessionActivityReport(snapshotWith({ loadedAt: "soon" }), words).generatedAt, null);
});

// A canary in every stored field, every extra field and the download reply.
test("a canary in every stored field never reaches a report, in any format", () => {
  const canary = "CANARY<img src=x>";
  const hostile = [
    { type: "scan-completed", level: canary, timestamp: canary, details: { elementCount: canary, riskScore: 1e21, extra: canary }, extra: canary },
    { type: "element-inspected", details: { tagName: canary, destinationCategory: canary, urlSignalCount: -1 } },
    { type: "finding-created", level: "notable", details: { findingType: canary, findingSeverity: canary, source: canary } },
    { type: "finding-created", details: { findingType: "constructor", findingSeverity: "__proto__", source: "scan" } },
    { type: canary }
  ];
  const snapshot = snapshotWith({
    activity: [{ tabId: 9, items: hostile }],
    downloads: { type: "download-checks", enabled: true, checked: canary, findings: [{ id: canary, at: canary, finding: { type: canary, severity: canary, reasons: [canary] } }, canary] },
    settings: { blockedSites: canary },
    extra: canary
  });
  const reports = [buildSessionActivityReport(snapshot, words), buildTabActivityReport(snapshot, 9, words)];
  for (const report of reports) {
    assert.notEqual(report, null);
    for (const output of [JSON.stringify(report), formatReportAsText(report), formatReportAsMarkdown(report), formatReportAsPdf(report)]) {
      assert.ok(!output.includes("CANARY") && !output.includes("<img"), output.slice(0, 60));
      assert.ok(!output.includes("constructor") && !output.includes("__proto__"));
    }
  }
  const text = formatReportAsText(reports[1]);
  assert.match(text, /Inspected as: Other element: 1/);
  assert.match(text, /Destination: Other destination: 1/);
  assert.match(text, /Other finding type, Other level: 2/);
  assert.deepEqual(reports[1].sections[0].summary.slice(-2), ["WebSentinel found 1 kind of pattern worth a closer look, 2 times in all.", REPORT_SENTENCES.closerLook], "no level said when it isn't a known one");
});

test("the largest finding section the reader can give still builds", () => {
  const names = [...Object.keys(words.findingLabels), "unknown-type", undefined];
  const levels = ["high", "medium", "low", "other", undefined];
  const items = [];
  for (const findingType of names) {
    for (const findingSeverity of levels) {
      const details = { source: "scan" };
      if (findingType !== undefined) details.findingType = findingType;
      if (findingSeverity !== undefined) details.findingSeverity = findingSeverity;
      items.push({ type: "finding-created", details });
    }
  }
  const snapshot = snapshotWith({ activity: [{ tabId: 1, items }] });
  const findings = buildSessionActivityReport(snapshot, words).sections.find((section) => section.id === "findings");
  // 14 finding types since decision 0038, plus an unknown and a missing one.
  assert.equal(findings.facts.length, 3 + 16 * 5);
  assert.notEqual(buildTabActivityReport(snapshot, 1, words), null);
  // Decision 0038 raised the limit to 100 facts: the largest section is
  // written in every format.
  const report = buildSessionActivityReport(snapshot, words);
  assert.match(formatReportAsText(report), /Other finding type, Other level: 1/);
  assert.match(formatReportAsMarkdown(report), /Link goes through a link shortener, Low/);
  assert.match(formatReportAsPdf(report), /^%PDF-/);
});

test("hostile tab ids, snapshots and words give null; a tab two lists claim isn't offered", () => {
  for (const tabId of [-1, 1.5, "7", NaN, 2 ** 53, null, undefined, {}, 8]) {
    assert.equal(buildTabActivityReport(snapshotWith(), tabId, words), null, String(tabId));
  }
  for (const snapshot of [null, [], "x", { activity: "x" }, { activity: {} }]) {
    assert.equal(buildSessionActivityReport(snapshot, words), null);
    assert.deepEqual(listReportTabs(snapshot, words), []);
  }
  for (const bad of [null, {}, { findingLabels: words.findingLabels }, { ...words, findingLabels: null }, { ...words, describeFindingContext: null }]) {
    assert.equal(buildSessionActivityReport(snapshotWith(), bad), null);
  }

  // "activity:7" and "activity:007" both read as tab 7.
  const twice = snapshotWith({ activity: [{ tabId: 7, items: steps() }, { tabId: 7, items: steps() }, { tabId: 8, items: steps() }, { tabId: 9, items: [{ type: "x" }] }] });
  assert.equal(buildTabActivityReport(twice, 7, words), null);
  assert.deepEqual(listReportTabs(twice, words), [{ tabId: 8, events: 5 }], "not 7 (two lists), not 9 (no events)");
});

test("every sentence the builders write passes the model's text rule, and none starts with a digit", () => {
  for (const sentence of Object.values(REPORT_SENTENCES)) assert.ok(isReportText(sentence) && /^[A-Za-z]/.test(sentence), sentence);
  for (const type of Object.keys(words.findingLabels)) assert.ok(isReportText(`${words.findingLabels[type]}: ${words.describeFindingContext(type)}`), type);
  for (const [checked, found] of [[0, 0], [1, 0], [3, 0], [3, 2]]) assert.ok(isReportText(words.describeDownloadChecks(checked, found)));
  for (const name of Object.values(words.findingLabels)) assert.ok(isReportText(`${name}, Medium`), name);
});

test("the builders don't change the snapshot, and give the same report twice", () => {
  const snapshot = snapshotWith();
  const before = structuredClone(snapshot);
  const first = buildSessionActivityReport(snapshot, words);
  buildTabActivityReport(snapshot, 7, words);
  listReportTabs(snapshot, words);
  assert.deepEqual(snapshot, before);
  assert.deepEqual(buildSessionActivityReport(snapshot, words), first);
});

// --- The preview and the file ------------------------------------------------------

test("the preview: defaults, and unknown or hostile choices fall back to them", () => {
  const snapshot = snapshotWith();
  const preview = buildReportPreview(snapshot, DEFAULT_REPORT_CHOICE, words);
  assert.equal(preview.kind, "session-activity");
  assert.equal(preview.format, "text");
  assert.equal(preview.text, formatReportAsText(buildSessionActivityReport(snapshot, words)));
  for (const choice of [null, "x", { kind: "constructor", format: "__proto__" }, { kind: "page-analysis", format: "html" }]) {
    const fallback = buildReportPreview(snapshot, choice, words);
    assert.deepEqual([fallback.kind, fallback.format], ["session-activity", "text"]);
  }
});

test("the preview of a tab report: the first tab with events, or a sentence when none has any", () => {
  const snapshot = snapshotWith({ activity: [{ tabId: 3, items: steps() }, { tabId: 9, items: steps() }] });
  const first = buildReportPreview(snapshot, { kind: "tab-activity", format: "text" }, words);
  assert.deepEqual([first.tabId, first.tabWasNotListed], [3, false]);
  assert.deepEqual(first.tabs, [{ tabId: 3, events: 5 }, { tabId: 9, events: 5 }]);

  const chosen = buildReportPreview(snapshot, { kind: "tab-activity", tabId: 9, format: "text" }, words);
  assert.equal(chosen.tabId, 9);
  assert.match(chosen.text, /Tab number: 9/);

  const gone = buildReportPreview(snapshot, { kind: "tab-activity", tabId: 5, format: "text" }, words);
  assert.deepEqual([gone.tabId, gone.tabWasNotListed], [3, true]);

  const none = buildReportPreview(snapshotWith({ activity: [] }), { kind: "tab-activity", tabId: 5, format: "pdf" }, words);
  assert.deepEqual([none.text, none.file, none.message, none.tabWasNotListed], [null, null, PREVIEW_MESSAGES.noTabs, false]);
});

test("PDF shows the plain text and saves the PDF; the others save what they show", () => {
  const snapshot = snapshotWith();
  const text = buildReportPreview(snapshot, { format: "text" }, words);
  const markdown = buildReportPreview(snapshot, { format: "markdown" }, words);
  const pdf = buildReportPreview(snapshot, { format: "pdf" }, words);
  assert.equal(text.file.content, text.text);
  assert.equal(markdown.file.content, markdown.text);
  assert.match(markdown.text, /^# Session Activity Report\n/);
  assert.equal(pdf.text, text.text);
  assert.ok(pdf.file.content.startsWith("%PDF-1.4\n"));
});

test("six file names and three media types, all from the tables", () => {
  const snapshot = snapshotWith();
  const seen = [];
  for (const kind of ["session-activity", "tab-activity"]) {
    for (const format of ["text", "markdown", "pdf"]) {
      const { file } = buildReportPreview(snapshot, { kind, tabId: 7, format }, words);
      seen.push([file.fileName, file.mediaType]);
      assert.ok(Object.isFrozen(file));
    }
  }
  assert.deepEqual(seen, [
    ["websentinel-session-activity.txt", "text/plain;charset=utf-8"],
    ["websentinel-session-activity.md", "text/markdown;charset=utf-8"],
    ["websentinel-session-activity.pdf", "application/pdf"],
    ["websentinel-tab-activity.txt", "text/plain;charset=utf-8"],
    ["websentinel-tab-activity.md", "text/markdown;charset=utf-8"],
    ["websentinel-tab-activity.pdf", "application/pdf"]
  ]);
});

test("the file's own check: printable ASCII and line feeds, known kinds and formats only", () => {
  assert.notEqual(buildExportFile("session-activity", "text", "Plain\ntext\n"), null);
  for (const content of ["", "Carriage\r\nreturn", "Tab\there", "Nul\u0000", "Zero\u200bwidth", "Curly \u2019", "Emoji \u{1f600}", null, 5]) {
    assert.equal(buildExportFile("session-activity", "text", content), null, JSON.stringify(content));
  }
  for (const [kind, format] of [["constructor", "text"], ["session-activity", "toString"], ["__proto__", "pdf"], ["page-analysis", "text"]]) {
    assert.equal(buildExportFile(kind, format, "Text\n"), null, `${kind} ${format}`);
  }
  // It's about encoding, not markup: keeping markup out is the model's job.
  assert.notEqual(buildExportFile("session-activity", "markdown", "<b>[x](y)</b>\n"), null);
});
