// Tests for extension/models/report.js, the report model (decision 0014 §3;
// Lesson 10.17.1 §3): it refuses, never repairs, reads each field once, and
// lets only a few characters through.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createReport,
  isReportText,
  REPORT_KINDS,
  REPORT_SCHEMA_VERSION,
  MAX_REPORT_SECTIONS,
  MAX_FACTS_PER_SECTION,
  MAX_NOTES_PER_SECTION,
  MAX_SUMMARY_PER_SECTION,
  MAX_EVIDENCE_PER_SECTION,
  MAX_REPORT_HEADING_LENGTH,
  MAX_REPORT_TEXT_LENGTH
} from "../extension/models/report.js";

const section = (overrides = {}) => ({ id: "scope", heading: "Scope", summary: ["A plain summary."], evidence: [], facts: [{ label: "Events held", value: 5 }], notes: ["A plain sentence."], ...overrides });
const build = (sections = [section()], kind = "session-activity", time = 1000) => createReport(kind, time, sections);

test("a valid report comes back rebuilt, frozen all the way down, with its title from the table", () => {
  const input = [section()];
  const report = build(input);
  assert.deepEqual(report, {
    schemaVersion: REPORT_SCHEMA_VERSION,
    kind: "session-activity",
    title: "Session Activity Report",
    generatedAt: 1000,
    sections: [{ id: "scope", heading: "Scope", summary: ["A plain summary."], evidence: [], facts: [{ label: "Events held", value: 5 }], notes: ["A plain sentence."] }]
  });
  assert.notEqual(report.sections, input);
  assert.notEqual(report.sections[0].facts[0], input[0].facts[0]);
  for (const part of [report, report.sections, report.sections[0], report.sections[0].summary, report.sections[0].facts, report.sections[0].facts[0], report.sections[0].evidence, report.sections[0].notes]) {
    assert.ok(Object.isFrozen(part));
  }
  assert.throws(() => {
    "use strict";
    report.sections[0].facts[0].value = 9;
  }, TypeError);
  assert.deepEqual(REPORT_KINDS.map(([id]) => id), ["session-activity", "tab-activity", "page-scan"]);
  assert.equal(build([section()], "tab-activity").title, "Tab Activity Report");
});

// Every character the list doesn't allow, at the start, the middle and the
// end of each text field. Each has a clean twin that builds.
const REFUSED = [..."<>`\\[]|*_#!&~=/?%@$^{}+", "\n", "\r", "\t", "\u0000", "\u001b", "\u007f", "\u00a0", "\u200b", "\u200d", "\u2060", "\ufeff", "\u2028", "\u0430", "\u03bf", "\u{1f600}", "\u2019", "\u201c"];

test("each refused character, anywhere in a label, a value, a heading, a summary or a note, gives null", () => {
  const places = {
    label: (text) => section({ facts: [{ label: text, value: 1 }] }),
    value: (text) => section({ facts: [{ label: "Label", value: text }] }),
    heading: (text) => section({ heading: text }),
    summary: (text) => section({ summary: [text] }),
    note: (text) => section({ notes: [text] })
  };
  let refused = 0;
  for (const character of REFUSED) {
    for (const [place, make] of Object.entries(places)) {
      for (const text of [`${character}Plain`, `Plain${character}text`, `Plain${character}`]) {
        assert.equal(build([make(text)]), null, `${place}: ${JSON.stringify(text)}`);
        refused += 1;
      }
      assert.notEqual(build([make("Plain text")]), null, `${place}: the clean twin`);
    }
  }
  assert.equal(refused, REFUSED.length * 15);
});

test("the allowed marks, and \" at the start, pass; a space, a mark or a dash at the start doesn't", () => {
  for (const text of ['"Allow" button next to "continue", "verify" or "download" wording', "Inspected as: Link", "It doesn't (yet) - 25.", "1. Starts with a digit", "Anywhere; this one too"]) {
    assert.ok(isReportText(text), text);
  }
  for (const text of [" Leading space", "Trailing space ", ".Dot first", "-Dash first", "(Paren first", ":Colon first", "", "'Quote first"]) {
    assert.equal(isReportText(text), false, JSON.stringify(text));
  }
});

test("limits: each one at its edge builds, one past it doesn't", () => {
  const many = (count, make) => Array.from({ length: count }, (_, index) => make(index));
  const fact = (index) => ({ label: `Label ${index}`, value: index });
  const word = (length) => "a".repeat(length);

  assert.notEqual(build(many(MAX_REPORT_SECTIONS, (index) => section({ id: `s${index}` }))), null);
  assert.equal(build(many(MAX_REPORT_SECTIONS + 1, (index) => section({ id: `s${index}` }))), null);
  assert.notEqual(build([section({ facts: many(MAX_FACTS_PER_SECTION, fact) })]), null);
  assert.equal(build([section({ facts: many(MAX_FACTS_PER_SECTION + 1, fact) })]), null);
  assert.notEqual(build([section({ summary: many(MAX_SUMMARY_PER_SECTION, () => "Summary.") })]), null);
  assert.equal(build([section({ summary: many(MAX_SUMMARY_PER_SECTION + 1, () => "Summary.") })]), null);
  assert.notEqual(build([section({ notes: many(MAX_NOTES_PER_SECTION, () => "Note.") })]), null);
  assert.equal(build([section({ notes: many(MAX_NOTES_PER_SECTION + 1, () => "Note.") })]), null);
  assert.notEqual(build([section({ heading: word(MAX_REPORT_HEADING_LENGTH) })]), null);
  assert.equal(build([section({ heading: word(MAX_REPORT_HEADING_LENGTH + 1) })]), null);
  assert.notEqual(build([section({ notes: [word(MAX_REPORT_TEXT_LENGTH)] })]), null);
  assert.equal(build([section({ notes: [word(MAX_REPORT_TEXT_LENGTH + 1)] })]), null);
  assert.equal(build([]), null, "no sections");
});

// Decision 0014 §4a: a summary is set as a paragraph or a Markdown list
// item, where "1. text" would open a numbered list.
test("a summary must start with a letter or \", not a digit; notes and labels may", () => {
  for (const text of ["You ran 2 scans.", '"Allow" wording was seen.']) assert.notEqual(build([section({ summary: [text] })]), null, text);
  for (const text of ["1 kind of pattern was found.", "2. Two", "007 times"]) assert.equal(build([section({ summary: [text] })]), null, text);
  assert.notEqual(build([section({ notes: ["1 kind of pattern."], facts: [{ label: "2 things", value: 1 }] })]), null);
  assert.notEqual(build([section({ summary: [] })]), null, "no summary is fine");
  assert.equal(build([section({ summary: "One." })]), null, "a list, not a string");
});

test("counts are safe integers of 0 or more; anything else gives null", () => {
  for (const value of [0, 1, Number.MAX_SAFE_INTEGER]) assert.notEqual(build([section({ facts: [{ label: "Count", value }] })]), null, String(value));
  for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, 1e21, null, undefined, true, 5n, [1], {}]) {
    assert.equal(build([section({ facts: [{ label: "Count", value }] })]), null, String(value));
  }
});

test("shape: unknown or missing keys, other kinds, foreign prototypes and repeated ids give null", () => {
  const cases = [
    [section({ extra: 1 })],
    [{ id: "scope", heading: "Scope", facts: [], notes: [] }],
    [section({ facts: [{ label: "Count", value: 1, extra: 1 }] })],
    [section({ facts: [{ label: "Count" }] })],
    [section({ facts: [Object.assign(Object.create({ inherited: 1 }), { label: "Count", value: 1 })] })],
    [Object.assign(Object.create(Array.prototype), section())],
    [section({ facts: [new Map([["label", "Count"]])] })],
    [section({ id: "Scope" })],
    [section({ id: "constructor-x".repeat(4) })],
    [section(), section()],
    [section({ facts: "not a list" })],
    [section({ notes: [1] })]
  ];
  for (const sections of cases) assert.equal(build(sections), null, JSON.stringify(sections).slice(0, 80));
  const symbolKey = section();
  symbolKey[Symbol("x")] = 1;
  assert.equal(build([symbolKey]), null, "a symbol key");
  assert.notEqual(build([Object.assign(Object.create(null), section())]), null, "a null prototype is plain");

  for (const kind of ["constructor", "__proto__", "toString", "page-analysis", "", null, 1]) assert.equal(build([section()], kind), null, String(kind));
});

test("the time: null or a time a Date can hold", () => {
  for (const time of [null, 1, 8.64e15]) assert.notEqual(createReport("session-activity", time, [section()]), null, String(time));
  for (const time of [0, -1, 8.64e15 + 1, NaN, Infinity, "1000", undefined]) assert.equal(createReport("session-activity", time, [section()]), null, String(time));
});

test("a getter or a proxy that throws gives null, never an exception", () => {
  const throwing = { get label() { throw new Error("MARKER"); }, value: 1 };
  assert.equal(build([section({ facts: [throwing] })]), null);
  const proxy = new Proxy([section()], { get() { throw new Error("MARKER"); } });
  assert.equal(createReport("session-activity", 1, proxy), null);
  const revocable = Proxy.revocable([section()], {});
  revocable.revoke();
  assert.equal(createReport("session-activity", 1, revocable.proxy), null);
});

test("each field is read once: a getter that turns hostile on its second read is copied clean", () => {
  let reads = 0;
  const fact = {
    get label() {
      reads += 1;
      return reads === 1 ? "Clean label" : "<img src=x>";
    },
    value: 1
  };
  const report = build([section({ facts: [fact] })]);
  assert.equal(report.sections[0].facts[0].label, "Clean label");
  assert.equal(reads, 1);
});

// Decision 0015 §3: page text, as a fact's { page } value or a reason in
// `evidence`, must arrive prepared: preparing it again changes nothing.
test("page text is accepted only as prepared: defanged, printable ASCII, trimmed, at most 300", () => {
  const report = build([section({ facts: [{ label: "Site", value: { page: "example[.]org" } }], evidence: ['The link goes to "www[.]evil[.]example".'] })]);
  assert.notEqual(report, null);
  assert.deepEqual(report.sections[0].facts[0].value, { page: "example[.]org" });
  assert.ok(Object.isFrozen(report.sections[0].facts[0].value));
  assert.ok(Object.isFrozen(report.sections[0].evidence));

  for (const raw of ["example.org", "www.x.y", "http://x", "user@x.y", "a\u202Eb", "caf\u00E9", " spaced", "two  spaces", "x".repeat(301), "", 5, null]) {
    assert.equal(build([section({ evidence: [raw] })]), null, `evidence ${JSON.stringify(raw)}`);
    assert.equal(build([section({ facts: [{ label: "Site", value: { page: raw } }] })]), null, `value ${JSON.stringify(raw)}`);
  }
  assert.equal(build([section({ facts: [{ label: "Site", value: "example[.]org" }] })]), null, "our own words can't hold brackets");
  assert.equal(build([section({ facts: [{ label: "Site", value: { page: "a", extra: 1 } }] })]), null, "{ page } and nothing else");
  assert.equal(build([section({ facts: [{ label: "Site", value: Object.assign(Object.create({ page: "a" }), {}) }] })]), null, "an inherited page");
});

test("at most ten reasons a section", () => {
  const reasons = (count) => Array.from({ length: count }, (_, index) => `Reason ${index}`);
  assert.notEqual(build([section({ evidence: reasons(MAX_EVIDENCE_PER_SECTION) })]), null);
  assert.equal(build([section({ evidence: reasons(MAX_EVIDENCE_PER_SECTION + 1) })]), null);
  assert.equal(build([section({ evidence: "Reason" })]), null, "a list, not a string");
});
