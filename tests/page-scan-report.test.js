// Tests for the Page Scan Report (decision 0015): the stored scan's reader
// (dashboard-summaries.js readScanRecord), its builder (report-builders.js),
// and what each format does with text the page chose. The expected text
// was written by hand; its wrapping was checked with Python's textwrap,
// which shares no code with the product.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { buildPageScanReport, listScanTabs, SCAN_SENTENCES, describeReasonsNotKept } from "../extension/dashboard/report-builders.js";
import { readScanRecord } from "../extension/dashboard/dashboard-summaries.js";
import { formatReportAsText, formatReportAsMarkdown, formatReportAsPdf, escapeMarkdown } from "../extension/dashboard/report-formats.js";
import { buildReportPreview, PREVIEW_MESSAGES } from "../extension/dashboard/report-preview.js";
import { isReportText, MAX_EVIDENCE_PER_SECTION } from "../extension/models/report.js";
import { openReport, findAll } from "./helpers/report-page.js";

const presentation = vm.createContext({ document: {} });
vm.runInContext(readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8"), presentation);
const words = {
  findingLabels: vm.runInContext("FINDING_TYPE_LABELS", presentation),
  describeFindingContext: presentation.describeFindingContext,
  describeDownloadChecks: presentation.describeDownloadChecks
};

const LOADED_AT = Date.UTC(2026, 9, 29, 12, 0, 0);
const RECORD = {
  scannedAt: 1761739200000,
  page: { host: "shop.example", protocol: "https:" },
  counts: { elements: 40, links: 5, buttons: 2, forms: 1, iframes: 0 },
  findings: [
    { type: "text-destination-mismatch", severity: "medium", score: 25, count: 1, reasons: ['The link text says "paypal.com", but the link goes to www.evil.example.'] }
  ],
  risk: { score: 25, contributions: [{ type: "text-destination-mismatch", severity: "medium", points: 25 }] }
};
const snapshotWith = (record, tabId = 9) => ({ scans: [{ tabId, record }], loadedAt: LOADED_AT });

const EXPECTED = `Page Scan Report
================

Data read: 2026-10-29 12:00:00 UTC
The time is when the dashboard last read what WebSentinel keeps, not when
anything in this report happened.

In short
  - The newest scan of this tab found 1 kind of pattern worth a closer look. The
    highest level was Medium.
  - Its risk score was 25 out of 100.
  - These are things worth a closer look, not proof of harm.

Page
  The scan checked 40 parts of the page, including 5 links, 2 buttons, 1 form
  and 0 embedded frames.
  - Site: shop[.]example
  - Connection: Encrypted (https)
  - Parts of the page: 40
  - Links: 5
  - Buttons: 2
  - Forms: 1
  - Embedded frames: 0

Link text names a different site
  Level Medium, on 1 part of the page.
  - Level: Medium
  - Parts of the page: 1
  Reason: The link text says "paypal[.]com", but the link goes to
          www[.]evil[.]example.
  Note: Links that show one site and go to another can be used to trick people
        into trusting the wrong page.

How the score adds up
  Each kind of finding adds points once, by level: Low 10, Medium 25, High 40.
  The score is the total, capped at 100.
  - Link text names a different site, Medium: 25
  - Total: 25
  - Risk score: 25

What this report can't say
  Note: This report is of the newest scan of this tab only. WebSentinel keeps no
        older scans.
  Note: A finding is a reason to look more closely, not proof of harm. No
        findings doesn't mean the page is safe.
  Note: Text from the page is shown as WebSentinel found it, with four changes.
        Dots in site names, file names and numeric addresses go in square
        brackets, as do at signs, and "http" is written "hxxp", so readers and
        chat apps are unlikely to turn them into links.
  Note: Characters outside plain ASCII are written as their Unicode code point,
        so hidden and lookalike characters show. Runs of spaces and line breaks
        become one space, and anything longer than 300 characters is shortened
        in the middle, keeping its start and its end, with three dots between.
  Note: WebSentinel keeps no full page address, query or page title, so this
        report has none.
`;

test("the Page Scan Report, as plain text", () => {
  assert.equal(formatReportAsText(buildPageScanReport(snapshotWith(RECORD), 9, words)), EXPECTED);
});

test("the PDF draws each reason, beside its bar, and the Markdown sets it as a paragraph", () => {
  const report = buildPageScanReport(snapshotWith(RECORD), 9, words);
  const pdf = formatReportAsPdf(report);
  assert.ok(pdf.includes('(Reason: The link text says "paypal[.]com", but the link goes to www[.]evil[.]example.) Tj'));
  assert.match(pdf, /0\.043 0\.361 0\.678 rg 58 [\d.]+ 2 [\d.]+ re f/, "the blue bar");
  assert.ok(formatReportAsMarkdown(report).includes('\n\nReason: The link text says \\"paypal\\[\\.\\]com\\"\\, but the link goes to www\\[\\.\\]evil\\[\\.\\]example\\.\n\n'));
});

test("the scan time isn't in any format; the report's only time is when the data was read", () => {
  const report = buildPageScanReport(snapshotWith(RECORD), 9, words);
  for (const output of [JSON.stringify(report), formatReportAsText(report), formatReportAsMarkdown(report), formatReportAsPdf(report)]) {
    assert.ok(!output.includes("1761739200000") && !output.includes("2025-10-29"), "no scan time");
  }
  assert.equal(report.generatedAt, LOADED_AT);
});

// Decision 0015 §2: the text a page can choose, in a file someone saves.
const HOSTILE_REASONS = [
  'The suggested file name "report\u202Ecod.pdf.exe" ends in ".exe".',
  'The suggested file name "![i](http://localhost:8000/beacon.png).pdf.exe" ends in ".exe".',
  'The suggested file name "[click](https://evil.example/x).pdf.exe" ends in ".exe".',
  'The suggested file name "<img src=x onerror=alert(1)>.pdf.exe" ends in ".exe".',
  'The link text says "www.evil.example", but the link goes to user@evil.example.',
  'The suggested file name "\u001b[31mred\u001b[0m.pdf.exe" ends in ".exe".',
  'The suggested file name "p\u0430ypal.pdf.exe" ends in ".exe".',
  `The suggested file name "${"a".repeat(5000)}.pdf.exe" ends in ".exe".`,
  "# Heading\n1. list\n> quote\n| a | b |",
  "The link goes to a numeric address (192.168.0.1) instead of a named site.",
  "Eleventh reason.",
  "Twelfth reason."
];
const HOSTILE = {
  ...RECORD,
  page: { host: "evil.example", protocol: "http:" },
  findings: [{ type: "download-indicator-link", severity: "high", count: 12, reasons: HOSTILE_REASONS }]
};

test("a hostile scan: no link, image, HTML, hidden character or address survives in any format", () => {
  const report = buildPageScanReport(snapshotWith(HOSTILE), 9, words);
  const text = formatReportAsText(report);
  const markdown = formatReportAsMarkdown(report);
  const pdf = formatReportAsPdf(report);
  for (const [name, output] of [["text", text], ["markdown", markdown], ["pdf", pdf]]) {
    assert.match(output, /^[\n\x20-\x7e]+$/, `${name}: printable ASCII`);
    for (const raw of ["www.", "http://", "https://", "evil.example", "user@", "192.168.0.1", "\u202E", "\u001b"]) {
      assert.ok(!output.includes(raw), `${name}: ${JSON.stringify(raw)}`);
    }
  }
  assert.ok(text.includes("report[U+202E]cod[.]pdf[.]exe"), "the override shows as its code");
  assert.ok(text.includes("p[U+0430]ypal[.]pdf[.]exe"), "the lookalike letter too");
  assert.ok(text.includes("[U+001B][31mred[U+001B][0m"), "and the terminal escape");
  assert.ok(text.includes("www[.]evil[.]example") && text.includes("user[@]evil[.]example") && text.includes("192[.]168[.]0[.]1"));
  assert.ok(text.includes("- Site: evil[.]example") && text.includes("- Connection: Not encrypted (http)"));

  // Markdown: every punctuation mark in a reason is escaped, so nothing can
  // open a link, an image, HTML or a block.
  const reasons = markdown.split("\n").filter((line) => line.startsWith("Reason: "));
  assert.equal(reasons.length, MAX_EVIDENCE_PER_SECTION);
  for (const line of reasons) {
    const body = line.slice("Reason: ".length);
    assert.ok(![...body].some((character, index) => /[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(character) && body[index - 1] !== "\\" && character !== "\\"), line);
  }
  for (const pattern of [/!\[/, /\]\(/, /<img/]) assert.doesNotMatch(markdown.replace(/\\./g, ""), pattern, String(pattern));
  // Page text never starts a line: it follows "Reason: " or a bold label, so
  // a "#", ">", "1." or "|" in it can't open a heading, a quote, a list or a
  // table. The four-line reason became one escaped line.
  assert.ok(reasons.includes("Reason: \\# Heading 1\\. list \\> quote \\| a \\| b \\|"));

  // Ten reasons shown, and what's left said.
  assert.ok(text.includes("Note: 2 more reasons are shown on the full report page."));
  assert.ok(!text.includes("Eleventh reason"));
  // The plain text keeps one long word whole on its line (report-formats.js),
  // so the 5,000-character name is one line, shortened with the rest of its
  // reason to 300 characters in the middle (decision 0041): the reason's
  // explanation, after the name, stays.
  const longest = text.split("\n").find((line) => line.includes("aaaa"));
  assert.ok(longest.trim().length <= 300, "cut to 300");
  assert.match(longest, /a\.\.\.a/, "shortened in the middle");
  assert.ok(text.replace(/\n +/g, " ").includes('[.]pdf[.]exe" ends in ".exe"'), "the end of the name and the explanation stay");
});

test("the reader: shape gates, labels from the tables, page text prepared, nothing raw", () => {
  const read = readScanRecord(
    {
      page: { host: "a\u202Eb.example", protocol: "javascript:" },
      counts: { elements: -1, links: 1.5, buttons: "2", forms: 1e21, iframes: 3 },
      findings: [{ type: "constructor", severity: "__proto__", count: -2, reasons: ["ok.example", 5, null, {}, "  "] }, "string", null],
      risk: { score: "25", contributions: [{ type: "x", severity: "high", points: -5 }, 7] }
    },
    words.findingLabels
  );
  assert.equal(read.site, "a[U+202E]b[.]example");
  assert.deepEqual([read.connection, read.otherProtocol], [null, "javascript:"]);
  assert.deepEqual(read.counts, { elements: null, links: null, buttons: null, forms: null, iframes: 3 });
  assert.equal(read.findings.length, 1);
  assert.deepEqual([read.findings[0].findingName, read.findings[0].severityWord, read.findings[0].parts, read.findings[0].reasons], ["Other finding type", "Other level", null, ["ok[.]example"]]);
  assert.equal(read.score, null);
  assert.deepEqual(read.contributions.map((entry) => [entry.findingName, entry.severityWord, entry.points]), [["Other finding type", "High", null]]);
  for (const raw of [null, [], "x", 5]) assert.equal(readScanRecord(raw, words.findingLabels), null);

  const report = buildPageScanReport(snapshotWith({ page: { host: "a\u202Eb.example", protocol: "javascript:" } }), 9, words);
  const text = formatReportAsText(report);
  assert.ok(text.includes("- Connection: javascript:"), "an unusual protocol is shown as page text");
  assert.ok(text.includes(SCAN_SENTENCES.noFindingScan.slice(0, 40)));
  assert.ok(text.includes("Note: No finding added points."));
  assert.ok(text.includes("Some of the newest scan's counts weren't recorded."));
});

test("which tabs: one stored scan each; none, two or a hostile tab id gives no report", () => {
  const snapshot = { scans: [{ tabId: 3, record: RECORD }, { tabId: 7, record: RECORD }, { tabId: 7, record: RECORD }, { tabId: -1, record: RECORD }, null], loadedAt: LOADED_AT };
  assert.deepEqual(listScanTabs(snapshot), [{ tabId: 3 }], "7 is claimed twice");
  assert.equal(buildPageScanReport(snapshot, 7, words), null);
  assert.equal(buildPageScanReport(snapshot, 4, words), null);
  for (const tabId of [-1, "3", 1.5, null]) assert.equal(buildPageScanReport(snapshot, tabId, words), null, String(tabId));
  for (const bad of [null, {}, { scans: "x" }]) {
    assert.equal(buildPageScanReport(bad, 3, words), null);
    assert.deepEqual(listScanTabs(bad), []);
  }
});

test("the score: a line per finding, the total, and the cap", () => {
  const capped = {
    ...RECORD,
    findings: [],
    risk: { score: 100, contributions: [40, 40, 25].map((points, index) => ({ type: ["possible-click-interception", "download-indicator-link", "text-destination-mismatch"][index], severity: points === 40 ? "high" : "medium", points })) }
  };
  const section = buildPageScanReport(snapshotWith(capped), 9, words).sections.find((entry) => entry.id === "score");
  assert.deepEqual(section.facts.at(-2), { label: "Total", value: 105 });
  assert.deepEqual(section.facts.at(-1), { label: "Risk score", value: 100 });
  assert.deepEqual(section.notes, [SCAN_SENTENCES.capped]);
});

test("findings come most severe first, each with the popup's explanation", () => {
  const record = {
    ...RECORD,
    findings: [
      { type: "text-destination-mismatch", severity: "medium", count: 1, reasons: ["One."] },
      { type: "possible-click-interception", severity: "high", count: 2, reasons: ["Two."] }
    ]
  };
  const report = buildPageScanReport(snapshotWith(record), 9, words);
  const headings = report.sections.map((section) => section.heading);
  assert.deepEqual(headings.slice(2, 4), ["Invisible layer may catch your clicks", "Link text names a different site"]);
  assert.deepEqual(report.sections[2].notes, [words.describeFindingContext("possible-click-interception")]);
  assert.ok(report.sections[0].summary[0].endsWith("The highest level was High."));
});

test("every sentence the scan report writes is our own words, and none starts with a digit", () => {
  for (const sentence of Object.values(SCAN_SENTENCES)) assert.ok(isReportText(sentence) && /^[A-Za-z]/.test(sentence), sentence);
});

test("Markdown escapes every ASCII punctuation character, and only those", () => {
  const punctuation = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).filter((character) => /[^A-Za-z0-9 ]/.test(character));
  assert.equal(punctuation.length, 32);
  assert.equal(escapeMarkdown(punctuation.join("")), punctuation.map((character) => `\\${character}`).join(""));
  assert.equal(escapeMarkdown("Plain words 123"), "Plain words 123");
});

test("the preview: a third kind, the tabs with a scan, and the file names", () => {
  const snapshot = { activity: [], scans: [{ tabId: 9, record: RECORD }], loadedAt: LOADED_AT };
  const text = buildReportPreview(snapshot, { kind: "page-scan", format: "text" }, words);
  assert.deepEqual([text.needsTab, text.tabs, text.tabId], [true, [{ tabId: 9 }], 9]);
  assert.equal(text.text, EXPECTED);
  const names = ["text", "markdown", "pdf"].map((format) => buildReportPreview(snapshot, { kind: "page-scan", format }, words).file.fileName);
  assert.deepEqual(names, ["websentinel-page-scan.txt", "websentinel-page-scan.md", "websentinel-page-scan.pdf"]);
  const none = buildReportPreview({ activity: [], scans: [] }, { kind: "page-scan", format: "text" }, words);
  assert.deepEqual([none.text, none.file, none.message], [null, null, PREVIEW_MESSAGES.noScans]);
});

// Decision 0036: the scan record keeps a finding's first 25 reasons and
// counts the rest. The report shows 10, says how many more the full report
// page shows, and then how many weren't kept, in the page's own sentence.
const NOT_KEPT_RECORD = {
  ...RECORD,
  findings: [
    {
      type: "download-indicator-link",
      severity: "medium",
      score: 25,
      count: 2000,
      reasons: Array.from({ length: 25 }, (_, i) => `The suggested file name "file-${i + 1}.pdf.exe" ends in ".exe".`),
      reasonsNotKept: 1975
    }
  ],
  risk: { score: 25, contributions: [{ type: "download-indicator-link", severity: "medium", points: 25 }] }
};

test("a finding whose reasons weren't all kept: 10 shown, 15 more on the full report page, and the rest said", () => {
  const report = buildPageScanReport(snapshotWith(NOT_KEPT_RECORD), 9, words);
  assert.notEqual(report, null, "the report's model accepts the note as its own words");
  const section = report.sections.find((entry) => entry.id === "finding-1");
  assert.equal(section.evidence.length, MAX_EVIDENCE_PER_SECTION);
  assert.deepEqual(section.notes.slice(-2), [
    "15 more reasons are shown on the full report page.",
    "WebSentinel kept the first 25 reasons. 1,975 more like these weren't kept."
  ]);
  assert.ok(section.summary[0].includes("on 2000 parts of the page"), "the parts are the finding's");
  for (const format of [formatReportAsText, formatReportAsMarkdown, formatReportAsPdf]) {
    assert.equal(typeof format(report), "string", format.name);
  }
  assert.ok(formatReportAsText(report).replace(/\s+/g, " ").includes("Note: WebSentinel kept the first 25 reasons. 1,975 more like these weren't kept."));
});

test("with nothing left out, there's no note about it", () => {
  const report = buildPageScanReport(snapshotWith({ ...NOT_KEPT_RECORD, findings: [{ ...NOT_KEPT_RECORD.findings[0], reasonsNotKept: undefined }] }), 9, words);
  const section = report.sections.find((entry) => entry.id === "finding-1");
  assert.equal(section.notes.at(-1), "15 more reasons are shown on the full report page.");
  assert.ok(!section.notes.some((note) => note.includes("kept")));
});

test("the reader takes the count left out only as a whole number of 0 or more, else 0", () => {
  const read = (reasonsNotKept) =>
    readScanRecord({ ...NOT_KEPT_RECORD, findings: [{ ...NOT_KEPT_RECORD.findings[0], reasonsNotKept }] }, words.findingLabels).findings[0].reasonsNotKept;
  assert.equal(read(1975), 1975);
  assert.equal(read(0), 0);
  for (const bad of [undefined, -1, 1.5, "5", null, Number.NaN, 2 ** 60, [3]]) assert.equal(read(bad), 0, String(bad));
});

test("the Page Scan Report and the full report page say the same sentence", async () => {
  for (const notKept of [1975, 1, 7]) {
    const stored = { ...NOT_KEPT_RECORD, scannedAt: LOADED_AT, findings: [{ ...NOT_KEPT_RECORD.findings[0], reasonsNotKept: notKept }] };
    const { root } = await openReport("?tab=9", { "scan:9": stored });
    const onPage = findAll(root, "finding-not-kept").map((node) => node.textContent);
    const report = buildPageScanReport(snapshotWith(stored), 9, words);
    assert.deepEqual(onPage, [describeReasonsNotKept(25, notKept)], String(notKept));
    assert.equal(report.sections.find((entry) => entry.id === "finding-1").notes.at(-1), onPage[0]);
  }
  assert.equal(describeReasonsNotKept(25, 1), "WebSentinel kept the first 25 reasons. 1 more like these wasn't kept.");
  assert.equal(describeReasonsNotKept(25, 1234567), "WebSentinel kept the first 25 reasons. 1,234,567 more like these weren't kept.");
});
