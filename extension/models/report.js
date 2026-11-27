// What a WebSentinel report is, and the one function that builds one
// (decision 0014 §3; Lesson 10.17.1 §3, "The Report Model"). A report is
// plain data: a kind, a title, the time the data was read, and sections of
// plain-language summaries, labelled facts and fixed sentences. The activity
// reports hold counts and fixed labels only. The Page Scan Report also
// quotes the page, as page text kept apart from our own words (below). No
// report has a field for a full page address, a page title or anything
// typed, and the text rule below refuses anything but a plain sentence.
//
// createReport() rebuilds every field, reads each one once, refuses a key
// it doesn't know, and returns null for anything that breaks a rule, so a
// mistake in a builder gives no report rather than a wrong one. It doesn't
// repair: a report with one field dropped looks complete. A getter or a
// proxy that throws gives null too (Lesson 10.17.1 §3).
//
// Two kinds of text (decision 0015 §3). Our own words pass REPORT_TEXT
// below. Text a page chose, in the Page Scan Report, is page text: a fact's
// value written { page: "…" }, or an item of a section's `evidence` (its
// reasons). It must arrive already prepared by preparePageText(), which the
// model checks by preparing it again and requiring nothing to change: so
// it's printable ASCII, with codes for anything else and addresses
// defanged, whoever built the report.
//
// Pure: no page, no storage, no clock.

import { preparePageText, isPageText } from "./page-text.js";

// 2: sections gained `summary` (decision 0014 §4a, 2026-10-29).
// 3: `evidence` and page-text values (decision 0015 §3, 2026-10-29).
export const REPORT_SCHEMA_VERSION = 3;

// [id, title]. An array searched with find(): an object lookup would
// answer for "constructor" (Lesson 10.16.1 §5).
export const REPORT_KINDS = Object.freeze([
  Object.freeze(["session-activity", "Session Activity Report"]),
  Object.freeze(["tab-activity", "Tab Activity Report"]),
  Object.freeze(["page-scan", "Page Scan Report"])
]);

// From the data: the largest section a builder can write is Findings with
// every name the reader can give (14 known since decision 0038, "Other
// finding type", "Not recorded") at every level (3, "Other level", "Not
// recorded"): 80 rows and 3 totals. The lesson's 40 would refuse such a
// report, and so did 80 once there were 14 kinds (decision 0038's build
// notes): 100 leaves room for three more.
// A Page Scan Report has a section per kind of finding (14), and four more.
export const MAX_REPORT_SECTIONS = 20;
// Reasons shown per finding (decision 0015 §3).
export const MAX_EVIDENCE_PER_SECTION = 10;
export const MAX_FACTS_PER_SECTION = 100;
export const MAX_SUMMARY_PER_SECTION = 6;
// A finding section's notes: one plain explanation per kind of finding (14)
// and the note on what a count is.
export const MAX_NOTES_PER_SECTION = 16;
export const MAX_REPORT_HEADING_LENGTH = 80;
export const MAX_REPORT_TEXT_LENGTH = 300;

// The latest time a Date can hold.
const LATEST_REPORT_TIME_MS = 8.64e15;

const SECTION_ID = /^[a-z][a-z0-9-]{0,31}$/;

// Letters, digits, space and . , : ; ' ( ) - " and nothing else, starting
// with a letter, a digit or ". None of < > ` \ [ ] | * _ # ! & ~ = / is
// allowed, so a string that passes can't open a tag, a code span, a link,
// a table cell, emphasis or a heading in Markdown, or reach a terminal as a
// control character. The lesson's list, plus two marks on purpose: " (one
// finding name starts with it) and ; (two of the popup's explanations use
// it), neither of which means anything in plain text, PDF, or Markdown
// outside link syntax, which needs [ or < (decision 0014 §3 and §4a). A
// sentence that needs another mark must widen this on purpose.
export const REPORT_TEXT = /^[A-Za-z0-9"][A-Za-z0-9 .,:;'()"-]*$/;

// A summary is set as a paragraph or a list item, so it must not start with
// a digit: in Markdown "1. text" at the start of a line opens a numbered
// list (Lesson 10.17.2 §5).
const SUMMARY_START = /^[A-Za-z"]/;

export function isReportText(value, maxLength = MAX_REPORT_TEXT_LENGTH) {
  return typeof value === "string" && value.length <= maxLength && !value.endsWith(" ") && REPORT_TEXT.test(value);
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

// Exactly these own keys, no more and no fewer.
function hasExactKeys(value, keys) {
  const own = Reflect.ownKeys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function isPreparedPageText(value) {
  return isPageText(value) && preparePageText(value) === value;
}

// Each field is read once into a local, and the result is built new, so an
// object whose getter answers differently the second time can't make the
// checked value differ from the copied one.

// A count, our own words, or page text as { page }.
function buildValue(value) {
  if (typeof value === "number") return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value === "string") return isReportText(value) ? value : null;
  if (!isPlainObject(value) || !hasExactKeys(value, ["page"])) return null;
  const page = value.page;
  return isPreparedPageText(page) ? Object.freeze({ page }) : null;
}

function buildFact(raw) {
  if (!isPlainObject(raw) || !hasExactKeys(raw, ["label", "value"])) return null;
  const label = raw.label;
  if (!isReportText(label)) return null;
  const value = buildValue(raw.value);
  return value === null ? null : Object.freeze({ label, value });
}

function buildEvidence(raw) {
  return isPreparedPageText(raw) ? raw : null;
}

function buildNote(raw) {
  return isReportText(raw) ? raw : null;
}

function buildSummary(raw) {
  return isReportText(raw) && SUMMARY_START.test(raw) ? raw : null;
}

function buildList(raw, maxLength, buildItem) {
  if (!Array.isArray(raw) || raw.length > maxLength) return null;
  const items = [];
  for (const entry of raw) {
    const item = buildItem(entry);
    if (item === null) return null;
    items.push(item);
  }
  return Object.freeze(items);
}

function buildSection(raw) {
  if (!isPlainObject(raw) || !hasExactKeys(raw, ["id", "heading", "summary", "facts", "evidence", "notes"])) return null;
  const id = raw.id;
  const heading = raw.heading;
  if (typeof id !== "string" || !SECTION_ID.test(id)) return null;
  if (!isReportText(heading, MAX_REPORT_HEADING_LENGTH)) return null;

  const summary = buildList(raw.summary, MAX_SUMMARY_PER_SECTION, buildSummary);
  const facts = buildList(raw.facts, MAX_FACTS_PER_SECTION, buildFact);
  const evidence = buildList(raw.evidence, MAX_EVIDENCE_PER_SECTION, buildEvidence);
  const notes = buildList(raw.notes, MAX_NOTES_PER_SECTION, buildNote);
  if (summary === null || facts === null || evidence === null || notes === null) return null;
  return Object.freeze({ id, heading, summary, facts, evidence, notes });
}

function buildReport(kind, generatedAt, sections) {
  const found = typeof kind === "string" ? REPORT_KINDS.find(([id]) => id === kind) : undefined;
  if (found === undefined) return null;

  const timeIsValid =
    generatedAt === null || (typeof generatedAt === "number" && Number.isFinite(generatedAt) && generatedAt > 0 && generatedAt <= LATEST_REPORT_TIME_MS);
  if (!timeIsValid) return null;

  const built = buildList(sections, MAX_REPORT_SECTIONS, buildSection);
  if (built === null || built.length === 0) return null;
  if (new Set(built.map((section) => section.id)).size !== built.length) return null;

  return Object.freeze({ schemaVersion: REPORT_SCHEMA_VERSION, kind: found[0], title: found[1], generatedAt, sections: built });
}

// A deeply frozen report, or null. `generatedAt` is when the data was read
// (a time a Date can hold) or null.
export function createReport(kind, generatedAt, sections) {
  try {
    return buildReport(kind, generatedAt, sections);
  } catch {
    return null;
  }
}
