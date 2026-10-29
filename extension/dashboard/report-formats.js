// A report as plain text, Markdown or PDF (decision 0014 §5 and §5a;
// Lesson 10.17.2). A writer reads only the report it's given: not the
// stored data, the page, the clock or the locale, so the same report gives
// the same output on any computer.
//
// Every writer first rebuilds the report with createReport(), so it prints
// only what the model accepts, and escapes nothing: the model's character
// list keeps out every character that starts markup, so text that would
// need escaping never gets here (Lesson 10.17.2 §2). Each field is read
// once, and a getter or proxy that throws gives null.
//
// Pure: no page, no browser call.

import { REPORT_SCHEMA_VERSION, createReport } from "../models/report.js";
import { writePdf } from "./report-pdf.js";

export const REPORT_LINE_WIDTH = 80;
export const REPORT_TIME_MEANING = "The time is when the dashboard last read what WebSentinel keeps, not when anything in this report happened.";
const NO_TIME = "Not recorded";
const TIME_OUT_OF_RANGE = "Time out of range";

// The last millisecond of the year 9999: past it, toISOString() prints a
// six-digit signed year (Lesson 10.17.2 §3).
const LAST_PRINTED_TIME_MS = 253402300799999;

// The model's list lets through "www.example.com", and three of five
// Markdown renderers made it a link (Lesson 10.17.2 §5). Some PDF readers
// link text that looks like an address too. No report text has it; a
// report that does gives no Markdown and no PDF.
const LINKABLE = /www\./i;

export function readFormattableReport(report) {
  try {
    if (report === null || typeof report !== "object") return null;
    const version = report.schemaVersion;
    const kind = report.kind;
    const generatedAt = report.generatedAt;
    const sections = report.sections;
    if (version !== REPORT_SCHEMA_VERSION) return null;
    return createReport(kind, generatedAt, sections);
  } catch {
    return null;
  }
}

// UTC, built from the number alone. `hasMeaning`: a time was printed, and
// the sentence saying what it's the time of goes with it.
export function formatReportTime(generatedAt) {
  if (generatedAt === null) return { text: NO_TIME, hasMeaning: false };
  if (generatedAt > LAST_PRINTED_TIME_MS) return { text: TIME_OUT_OF_RANGE, hasMeaning: false };
  const iso = new Date(generatedAt).toISOString();
  return { text: `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`, hasMeaning: true };
}

// `text` in lines of at most REPORT_LINE_WIDTH, the first starting with
// `firstIndent` and the rest with `nextIndent`. Runs of spaces count as one.
// A word longer than the width stays whole on its own line: breaking it
// would change what the text says.
export function wrapReportLine(text, firstIndent, nextIndent) {
  const words = text.split(/ +/);
  const lines = [];
  let line = firstIndent + words[0];
  for (const word of words.slice(1)) {
    if (line.length + 1 + word.length <= REPORT_LINE_WIDTH) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = nextIndent + word;
    }
  }
  lines.push(line);
  return lines;
}

// A section's summary is a list when it has more than one sentence (the
// "In short" section) and a paragraph when it has one.
const isSummaryList = (section) => section.summary.length > 1;

// A fact's value: a count, our own words, or page text as { page }
// (decision 0015 §3), which is printable ASCII with addresses defanged.
const valueText = (value) => (typeof value === "object" ? value.page : String(value));

// Page text in Markdown: every ASCII punctuation character escaped with a
// backslash. CommonMark: "Any ASCII punctuation character may be
// backslash-escaped", so the text can't open a link, an image, HTML,
// emphasis, a heading or a list.
export function escapeMarkdown(text) {
  return text.replace(/[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/g, "\\$&");
}
const markdownValue = (value) => (typeof value === "object" ? escapeMarkdown(value.page) : String(value));

// The plain text's lines. A "- " item is a list item: a fact, or an "In
// short" sentence. A note, a caveat or an explanation, starts "Note:"
// (decision 0014 §4a, 2026-10-29), and a one-sentence summary is a plain
// paragraph.
function textLines(copy) {
  const lines = [copy.title, "=".repeat(copy.title.length), ""];

  const time = formatReportTime(copy.generatedAt);
  lines.push(`Data read: ${time.text}`);
  if (time.hasMeaning) lines.push(...wrapReportLine(REPORT_TIME_MEANING, "", ""));

  for (const section of copy.sections) {
    lines.push("", section.heading);
    const [first, rest] = isSummaryList(section) ? ["  - ", "    "] : ["  ", "  "];
    for (const sentence of section.summary) lines.push(...wrapReportLine(sentence, first, rest));
    for (const fact of section.facts) lines.push(...wrapReportLine(`${fact.label}: ${valueText(fact.value)}`, "  - ", "    "));
    for (const reason of section.evidence) lines.push(...wrapReportLine(`Reason: ${reason}`, "  ", "          "));
    for (const note of section.notes) lines.push(...wrapReportLine(`Note: ${note}`, "  ", "        "));
  }
  return lines;
}

// Plain text: ASCII, at most 80 columns but for one long word, "\n" line
// ends and one at the end. Null when the model would refuse the report.
export function formatReportAsText(report) {
  const copy = readFormattableReport(report);
  if (copy === null) return null;
  return `${textLines(copy).join("\n")}\n`;
}

// Markdown, not wrapped. Fixed markers only: "#" for the title, "##" for a
// heading, "- **Label:** value" for a fact, and an italic paragraph
// starting "Note:" for a note, so no report text starts a block ("1. text" at the start of a line
// opens a list; Lesson 10.17.2 §5). A summary is a paragraph, or a "- "
// list for "In short", which is safe because the model refuses a summary
// that starts with a digit.
export function formatReportAsMarkdown(report) {
  const copy = readFormattableReport(report);
  if (copy === null) return null;

  const time = formatReportTime(copy.generatedAt);
  const blocks = [`# ${copy.title}`, `**Data read:** ${time.text}`];
  if (time.hasMeaning) blocks.push(`*${REPORT_TIME_MEANING}*`);
  for (const section of copy.sections) {
    blocks.push(`## ${section.heading}`);
    if (isSummaryList(section)) blocks.push(section.summary.map((sentence) => `- ${sentence}`).join("\n"));
    else blocks.push(...section.summary);
    if (section.facts.length > 0) blocks.push(section.facts.map((fact) => `- **${fact.label}:** ${markdownValue(fact.value)}`).join("\n"));
    for (const reason of section.evidence) blocks.push(`Reason: ${escapeMarkdown(reason)}`);
    for (const note of section.notes) blocks.push(`*Note: ${note}*`);
  }
  const text = `${blocks.join("\n\n")}\n`;
  return LINKABLE.test(text) ? null : text;
}

// The PDF (report-pdf.js): the same title, time, summaries, facts and
// notes as the plain text, laid out on pages, "In short" as a box. Null when the model would refuse the
// report, or when any of it holds "www.".
export function formatReportAsPdf(report) {
  const copy = readFormattableReport(report);
  if (copy === null) return null;
  if (textLines(copy).some((line) => LINKABLE.test(line))) return null;

  const time = formatReportTime(copy.generatedAt);
  return writePdf({
    title: copy.title,
    dataRead: `Data read: ${time.text}`,
    intro: time.hasMeaning ? REPORT_TIME_MEANING : null,
    sections: copy.sections.map((section) => ({
      heading: section.heading,
      summary: section.summary,
      boxed: isSummaryList(section),
      facts: section.facts.map((fact) => ({ label: fact.label, value: valueText(fact.value) })),
      evidence: section.evidence,
      notes: section.notes
    }))
  });
}

// What each format shows in the preview and what it saves: { shown,
// content }, or null. A PDF shows the plain text, which holds the same
// words.
function sameText(text) {
  return text === null ? null : { shown: text, content: text };
}

// [id, label, file extension, media type, write]. An array searched with
// find(), as the other tables are. text/markdown needs a charset (RFC 7763).
export const REPORT_FORMATS = Object.freeze([
  Object.freeze(["text", "Plain text", "txt", "text/plain;charset=utf-8", (report) => sameText(formatReportAsText(report))]),
  Object.freeze(["markdown", "Markdown", "md", "text/markdown;charset=utf-8", (report) => sameText(formatReportAsMarkdown(report))]),
  Object.freeze([
    "pdf",
    "PDF",
    "pdf",
    "application/pdf",
    (report) => {
      const text = formatReportAsText(report);
      const pdf = formatReportAsPdf(report);
      return text === null || pdf === null ? null : { shown: text, content: pdf };
    }
  ])
]);
