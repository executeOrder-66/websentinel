// Tests for extension/dashboard/report-formats.js (decision 0014 §5;
// Lesson 10.17.2): the writers read only the report, print only what the
// model accepts, and give the same text on any computer.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { createReport, REPORT_SCHEMA_VERSION } from "../extension/models/report.js";
import {
  formatReportAsText,
  formatReportAsMarkdown,
  formatReportAsPdf,
  formatReportTime,
  wrapReportLine,
  readFormattableReport,
  REPORT_LINE_WIDTH,
  REPORT_FORMATS
} from "../extension/dashboard/report-formats.js";

const section = (overrides = {}) => ({ id: "scope", heading: "Scope", summary: [], evidence: [], facts: [{ label: "Events held", value: 5 }], notes: ["A plain sentence."], ...overrides });
const report = (sections = [section()], time = Date.UTC(2026, 9, 27, 1, 8, 9)) => createReport("session-activity", time, sections);
const LONG_NOTE =
  "A finding event is one rule result: scanning or inspecting the same thing twice records it twice. These counts aren't a count of problems, and no finding doesn't mean a page is safe.";

test("the time: UTC from the number, and fixed words when there's none or it's past year 9999", () => {
  assert.deepEqual(formatReportTime(1), { text: "1970-01-01 00:00:00 UTC", hasMeaning: true });
  assert.deepEqual(formatReportTime(Date.UTC(2028, 1, 29, 23, 59, 59, 999)), { text: "2028-02-29 23:59:59 UTC", hasMeaning: true });
  assert.deepEqual(formatReportTime(253402300799999), { text: "9999-12-31 23:59:59 UTC", hasMeaning: true });
  assert.deepEqual(formatReportTime(253402300800000), { text: "Time out of range", hasMeaning: false });
  assert.deepEqual(formatReportTime(null), { text: "Not recorded", hasMeaning: false });

  const text = formatReportAsText(report([section()], null));
  assert.match(text, /Data read: Not recorded\n\nScope/, "no meaning sentence without a time");
});

test("the same output under any time zone", () => {
  const original = process.env.TZ;
  const outputs = new Set();
  try {
    for (const zone of ["UTC", "America/Los_Angeles", "Asia/Kolkata", "Pacific/Kiritimati"]) {
      process.env.TZ = zone;
      const sample = report();
      outputs.add(formatReportAsText(sample) + formatReportAsMarkdown(sample) + formatReportAsPdf(sample));
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
  assert.equal(outputs.size, 1);
});

test("wrapping: at most 80 columns, a hanging indent, runs of spaces as one, a long word kept whole", () => {
  const lines = wrapReportLine(LONG_NOTE, "  - ", "    ");
  assert.ok(lines.every((line) => line.length <= REPORT_LINE_WIDTH));
  assert.ok(lines[0].startsWith("  - A finding") && lines.slice(1).every((line) => line.startsWith("    ") && !line.startsWith("     ")));
  assert.deepEqual(wrapReportLine("Two  spaces", "", ""), ["Two spaces"]);
  const word = "a".repeat(90);
  assert.deepEqual(wrapReportLine(`Short ${word} end`, "  ", "    "), ["  Short", `    ${word}`, "    end"]);
  assert.deepEqual(wrapReportLine("x".repeat(80), "", ""), ["x".repeat(80)]);
  assert.deepEqual(wrapReportLine(`${"x".repeat(78)} yy`, "", ""), ["x".repeat(78), "yy"]);
  assert.deepEqual(wrapReportLine(`${"x".repeat(77)} yy`, "", ""), [`${"x".repeat(77)} yy`], "two words making exactly 80 stay on one line");
});

test("plain text: ASCII, line feeds, one at the end, no trailing spaces, no line over 80 but a long word", () => {
  const text = formatReportAsText(report([section({ notes: [LONG_NOTE, "b".repeat(120)] })]));
  assert.match(text, /^[\n\x20-\x7e]+$/);
  assert.ok(text.endsWith(".\n") || text.endsWith("b\n"));
  assert.ok(!text.endsWith("\n\n"));
  const lines = text.split("\n").slice(0, -1);
  assert.ok(lines.every((line) => !line.endsWith(" ")));
  assert.deepEqual(lines.filter((line) => line.length > REPORT_LINE_WIDTH), [`        ${"b".repeat(120)}`], "after \"  Note:\" on a line of its own");
  assert.equal(lines[lines.indexOf(`        ${"b".repeat(120)}`) - 1], "  Note:");
  assert.ok(text.startsWith("Session Activity Report\n=======================\n\nData read: 2026-10-27 01:08:09 UTC\n"));
});

// No word of a report may start a block: every line is one of the fixed
// markers, so "1. text" in a note can't open a list.
test("Markdown: every line starts with a fixed marker, notes are italic, nothing is wrapped", () => {
  const text = formatReportAsMarkdown(
    report([section({ heading: "1. Heading", facts: [{ label: "10) Another", value: "007. baz" }], notes: ["1. Starts a list", '"Quoted" note', LONG_NOTE] })])
  );
  const lines = text.split("\n");
  assert.equal(lines.at(-1), "", "one final line feed");
  for (const line of lines.slice(0, -1)) {
    assert.match(line, /^(|# Session Activity Report|\*\*Data read:\*\* .+|## .+|- \*\*.+:\*\* .+|\*[A-Za-z0-9"].*[^ ]\*|- [A-Za-z"].*|[A-Za-z"].*)$/, line);
  }
  assert.ok(lines.includes("*Note: 1. Starts a list*"));
  assert.ok(lines.includes("- **10) Another:** 007. baz"));
  assert.ok(lines.includes(`*Note: ${LONG_NOTE}*`), "not wrapped");
});

// Decision 0014 §4a: one summary sentence is a paragraph under the
// heading; more than one (the "In short" section) is a list.
test("summaries: a paragraph under the heading, or a list for more than one, in text and Markdown", () => {
  const sample = report([
    section({ id: "in-short", heading: "In short", summary: ["First point.", "Second point, long enough to need a second line when it is wrapped at eighty columns."], facts: [], notes: [] }),
    section({ summary: ["One plain sentence about the facts below."] })
  ]);
  const text = formatReportAsText(sample);
  assert.ok(text.includes("\nIn short\n  - First point.\n  - Second point, long enough to need a second line when it is wrapped at eighty\n    columns.\n"));
  assert.ok(text.includes("\nScope\n  One plain sentence about the facts below.\n  - Events held: 5\n  Note: A plain sentence.\n"));
  const markdown = formatReportAsMarkdown(sample);
  assert.ok(markdown.includes("## In short\n\n- First point.\n- Second point, long enough to need a second line when it is wrapped at eighty columns.\n\n## Scope"));
  assert.ok(markdown.includes("## Scope\n\nOne plain sentence about the facts below.\n\n- **Events held:** 5"));
});

test("www. gives no Markdown and no PDF, in any case and any place; plain text still prints, and near misses print everywhere", () => {
  for (const text of ["see www.example.com now", "WWW.Example.com", "wwww.example.com"]) {
    for (const sample of [report([section({ notes: [text] })]), report([section({ facts: [{ label: text, value: 1 }] })]), report([section({ heading: text })]), report([section({ summary: [`See ${text}`] })])]) {
      assert.equal(formatReportAsMarkdown(sample), null, text);
      assert.equal(formatReportAsPdf(sample), null, text);
      assert.ok(formatReportAsText(sample).includes(text));
    }
  }
  for (const text of ["ww.example.com", "www x.com", "example.com"]) {
    const sample = report([section({ notes: [text] })]);
    assert.ok(formatReportAsMarkdown(sample).includes(text), text);
    assert.notEqual(formatReportAsPdf(sample), null, text);
  }
});

test("the door: a report the model would refuse, a wrong version or a throwing getter gives null, and nothing is escaped", () => {
  const good = report();
  const writers = [formatReportAsText, formatReportAsMarkdown, formatReportAsPdf];
  const bad = [
    null,
    "report",
    { ...good, schemaVersion: REPORT_SCHEMA_VERSION + 1 },
    { ...good, kind: "constructor" },
    { ...good, sections: [{ ...good.sections[0], heading: "<script>" }] },
    { ...good, sections: [{ ...good.sections[0], notes: ["[x](https://e.example)"] }] },
    { ...good, sections: [{ ...good.sections[0], facts: [{ label: "![i](https://e.example/t.png)", value: 1 }] }] },
    { ...good, sections: [{ ...good.sections[0], extra: 1 }] },
    {
      schemaVersion: REPORT_SCHEMA_VERSION,
      get kind() {
        throw new Error("MARKER");
      }
    },
    new Proxy(good, {
      get() {
        throw new Error("MARKER");
      }
    })
  ];
  for (const write of writers) {
    bad.forEach((input, index) => assert.equal(write(input), null, `${write.name}: case ${index}`));
  }
  // A plain object shaped like a report prints the same as the model's own.
  assert.equal(formatReportAsText(JSON.parse(JSON.stringify(good))), formatReportAsText(good));
  assert.equal(readFormattableReport({ ...good, extra: "<b>" }).extra, undefined, "an extra field is never printed");
});

test("each field is read once", () => {
  const good = report();
  let reads = 0;
  const counted = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    kind: "session-activity",
    generatedAt: good.generatedAt,
    get sections() {
      reads += 1;
      return good.sections;
    }
  };
  assert.equal(formatReportAsText(counted), formatReportAsText(good));
  assert.equal(reads, 1);
});

test("the format table: three formats, each writing what it shows and what it saves", () => {
  assert.deepEqual(
    REPORT_FORMATS.map(([id, label, extension, type]) => [id, label, extension, type]),
    [
      ["text", "Plain text", "txt", "text/plain;charset=utf-8"],
      ["markdown", "Markdown", "md", "text/markdown;charset=utf-8"],
      ["pdf", "PDF", "pdf", "application/pdf"]
    ]
  );
  const sample = report();
  const [text, markdown, pdf] = REPORT_FORMATS.map((format) => format[4](sample));
  assert.deepEqual(text, { shown: formatReportAsText(sample), content: formatReportAsText(sample) });
  assert.deepEqual(markdown, { shown: formatReportAsMarkdown(sample), content: formatReportAsMarkdown(sample) });
  assert.deepEqual(pdf, { shown: formatReportAsText(sample), content: formatReportAsPdf(sample) });
  for (const format of REPORT_FORMATS) assert.equal(format[4](null), null);
});
