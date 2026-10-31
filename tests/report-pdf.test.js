// Tests for extension/dashboard/report-pdf.js, the PDF writer (decision
// 0014 §5a, amended 2026-10-28), against the rules of the PDF 1.7
// specification it cites. A small reader below checks the file's
// structure: every byte offset the cross-reference table gives, every
// stream's length, the page tree. It also reads every run of text back, to
// check that each one sits inside the margins. macOS's PDFKit, an
// independent reader, is run at build time and recorded in docs/phases.md,
// since it runs only on a Mac.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { writePdf, wrapToWidth, textWidth, escapePdfText, PDF_FONTS, BODY_BOTTOM } from "../extension/dashboard/report-pdf.js";

const LEFT = 56;
const RIGHT = 539;
const FOOTER_BASELINE = 36;

const doc = (fields = {}) => ({
  title: "Session Activity Report",
  dataRead: "Data read: 2026-10-28 11:46:00 UTC",
  intro: "The time is when the dashboard last read what WebSentinel keeps.",
  sections: [{ heading: "Scope", summary: [], boxed: false, evidence: [], facts: [{ label: "Events held", value: "5" }], notes: ["A plain note."] }],
  ...fields
});

// Reads the structure: the objects by number, checked against the xref.
function readPdf(pdf) {
  assert.ok(pdf.startsWith("%PDF-1.4\n"), "the header");
  assert.ok(pdf.endsWith("%%EOF\n"));
  const startxref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)[1]);
  assert.equal(pdf.slice(startxref, startxref + 5), "xref\n", "startxref points at xref");

  const [, first, count] = /^xref\n(\d+) (\d+)\n/.exec(pdf.slice(startxref)).map(Number);
  assert.equal(first, 0);
  const tableStart = startxref + `xref\n0 ${count}\n`.length;
  const entries = [];
  for (let index = 0; index < count; index += 1) {
    const entry = pdf.slice(tableStart + index * 20, tableStart + (index + 1) * 20);
    assert.match(entry, /^\d{10} \d{5} [nf] \n$/, `entry ${index} is 20 bytes ending in a space and a line feed`);
    entries.push(entry);
  }
  assert.equal(entries[0], "0000000000 65535 f \n");

  const objects = {};
  for (let number = 1; number < count; number += 1) {
    const offset = Number(entries[number].slice(0, 10));
    const header = `${number} 0 obj\n`;
    assert.equal(pdf.slice(offset, offset + header.length), header, `object ${number} is at its offset`);
    objects[number] = pdf.slice(offset + header.length, pdf.indexOf("\nendobj\n", offset));
  }
  const trailer = /trailer\n<< \/Size (\d+) \/Root 1 0 R \/Info 6 0 R >>\n/.exec(pdf);
  assert.ok(trailer, "the trailer");
  assert.equal(Number(trailer[1]), count);
  return objects;
}

function streamOf(body) {
  const match = /^<< \/Length (\d+) >>\nstream\n([\s\S]*)\nendstream$/.exec(body);
  assert.ok(match, "a stream object");
  assert.equal(match[2].length, Number(match[1]), "the stream's length, without the line feed before endstream");
  return match[2];
}

const FONT_BY_NAME = { F1: PDF_FONTS.regular, F2: PDF_FONTS.bold, F3: PDF_FONTS.italic };

// Each page's runs of text: { font, size, x, y, text }.
function pagesOf(pdf) {
  const objects = readPdf(pdf);
  const kids = /\/Kids \[([^\]]*)\] \/Count (\d+)/.exec(objects[2]);
  const pageNumbers = kids[1].split(" 0 R").map((part) => part.trim()).filter(Boolean).map(Number);
  assert.equal(pageNumbers.length, Number(kids[2]));
  return pageNumbers.map((number) => {
    const page = objects[number];
    assert.match(page, /^<< \/Type \/Page \/Parent 2 0 R \/MediaBox \[0 0 595 842\] /);
    const content = streamOf(objects[Number(/\/Contents (\d+) 0 R/.exec(page)[1])]);
    return [...content.matchAll(/BT \/(F\d) ([\d.]+) Tf [\d. ]+ rg ([\d.]+) ([\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj ET/g)].map((match) => ({
      font: match[1],
      size: Number(match[2]),
      x: Number(match[3]),
      y: Number(match[4]),
      text: match[5].replace(/\\(.)/g, "$1")
    }));
  });
}

test("the objects: the catalog, three standard fonts in WinAnsiEncoding, the title", () => {
  const objects = readPdf(writePdf(doc()));
  assert.equal(objects[1], "<< /Type /Catalog /Pages 2 0 R /Lang (en) >>");
  assert.equal(objects[3], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  assert.equal(objects[4], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  assert.equal(objects[5], "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");
  assert.equal(objects[6], "<< /Title (Session Activity Report) >>");
});

// Adobe's AFM files list code 39 as quoteright (222 in Helvetica) in their
// own encoding; under WinAnsiEncoding it's quotesingle (191, bold 238).
test("the widths are Adobe's, read by glyph name for WinAnsiEncoding", () => {
  const width = (text, font) => textWidth(text, font, 1000);
  assert.equal(width(" ", PDF_FONTS.regular), 278);
  assert.equal(width("W", PDF_FONTS.regular), 944);
  assert.equal(width("'", PDF_FONTS.regular), 191);
  assert.equal(width("'", PDF_FONTS.bold), 238);
  assert.equal(width("`", PDF_FONTS.regular), 333, "grave, not quoteleft");
  assert.equal(width("@", PDF_FONTS.bold), 975);
  assert.deepEqual(PDF_FONTS.italic[2], PDF_FONTS.regular[2]);
  for (const font of Object.values(PDF_FONTS)) assert.equal(font[2].length, 95);
});

test("wrapping to a width: every line fits, and a word too long for the line is cut", () => {
  const text = "A finding event is one rule result: scanning or inspecting the same thing twice records it twice.";
  for (const width of [80, 200, 483]) {
    const lines = wrapToWidth(text, PDF_FONTS.italic, 9, width);
    assert.ok(lines.every((line) => textWidth(line, PDF_FONTS.italic, 9) <= width), String(width));
    assert.equal(lines.join(" "), text);
  }
  const long = "a".repeat(300);
  const pieces = wrapToWidth(long, PDF_FONTS.regular, 10, 100);
  assert.ok(pieces.length > 1 && pieces.every((line) => textWidth(line, PDF_FONTS.regular, 10) <= 100));
  assert.equal(pieces.join(""), long);
  assert.deepEqual(wrapToWidth("", PDF_FONTS.regular, 10, 100), [""]);
});

test("every run of text sits inside the margins, values right-aligned, and the band holds the title and time", () => {
  const facts = [
    { label: "Tab number", value: "864430463" },
    { label: '"Allow" button next to "continue", "verify" or "download" wording, Low', value: "1" },
    { label: `Long ${"label ".repeat(40)}end`, value: "Couldn't be read" }
  ];
  const [page] = pagesOf(writePdf(doc({ sections: [{ heading: "Findings", summary: ["One summary line."], boxed: false, evidence: [], facts, notes: ["A note."] }] })));
  for (const run of page) {
    const width = textWidth(run.text, FONT_BY_NAME[run.font], run.size);
    assert.ok(run.x >= LEFT - 0.01 && run.x + width <= RIGHT + 0.01, `${run.text}: ${run.x} + ${width}`);
    assert.ok(run.y === FOOTER_BASELINE || run.y >= BODY_BOTTOM, `${run.text} at ${run.y}`);
  }
  const value = page.find((run) => run.text === "864430463");
  assert.equal(value.font, "F2");
  assert.ok(Math.abs(value.x + textWidth("864430463", PDF_FONTS.bold, 10) - (RIGHT - 8)) < 0.01, "right-aligned");
  assert.deepEqual(page.slice(0, 3).map((run) => run.text), ["WebSentinel", "Session Activity Report", "Data read: 2026-10-28 11:46:00 UTC"]);
  assert.deepEqual(page.slice(-2).map((run) => run.text), ["WebSentinel - Session Activity Report", "Page 1 of 1"]);
});

test("pages: a long report breaks onto more, with a running header, Page n of m, and no heading left last", () => {
  const sections = Array.from({ length: 6 }, (_, index) => ({
    heading: `Section ${index}`,
    summary: [],
    boxed: false, evidence: [],
    facts: Array.from({ length: 14 }, (__, row) => ({ label: `Row ${index}.${row}`, value: String(row) })),
    notes: ["A note under the table, long enough to wrap onto a second line when the page is narrow enough to need it."]
  }));
  const pages = pagesOf(writePdf(doc({ sections })));
  assert.ok(pages.length >= 3);
  pages.forEach((runs, index) => {
    const footer = runs.filter((run) => run.y === FOOTER_BASELINE).map((run) => run.text);
    assert.deepEqual(footer, ["WebSentinel - Session Activity Report", `Page ${index + 1} of ${pages.length}`]);
    if (index > 0) assert.deepEqual(runs.slice(0, 2).map((run) => run.text), ["WebSentinel", "Session Activity Report"], "the running header");
    const body = runs.filter((run) => run.y !== FOOTER_BASELINE);
    assert.ok(body.every((run) => run.y >= BODY_BOTTOM), `page ${index + 1}: nothing runs into the footer`);
    const last = body.at(-1);
    assert.ok(!(last.font === "F2" && last.size === 13), `page ${index + 1} ends with a heading`);
  });
  const all = pages.flat().map((run) => run.text);
  for (const section of sections) {
    assert.ok(all.includes(section.heading));
    for (const fact of section.facts) assert.ok(all.includes(fact.label));
  }
});

const plainSection = (heading, rows, fields = {}) => ({
  heading,
  summary: [],
  boxed: false, evidence: [],
  facts: Array.from({ length: rows }, (_, row) => ({ label: `${heading} row ${row}`, value: String(row) })),
  notes: [],
  ...fields
});

// Decision 0014 §4a: "In short" is a box, and a one-sentence summary sits
// between the heading and the table.
test("In short is a light-blue box with its heading and a bullet per sentence; a summary sits above its table", () => {
  const pdf = writePdf(doc({
    sections: [
      { heading: "In short", summary: ["First point.", "Second point."], boxed: true, evidence: [], facts: [], notes: [] },
      plainSection("Scope", 2, { summary: ["One summary line."] })
    ]
  }));
  const [page] = pagesOf(pdf);
  const texts = page.map((run) => run.text);
  const at = (text) => texts.indexOf(text);
  assert.ok(at("In short") < at("First point.") && at("First point.") < at("Second point.") && at("Second point.") < at("Scope"));
  assert.ok(at("Scope") < at("One summary line.") && at("One summary line.") < at("Scope row 0"));
  const box = page.find((run) => run.text === "In short");
  assert.deepEqual([box.font, box.size], ["F2", 11]);
  const lead = page.find((run) => run.text === "One summary line.");
  assert.deepEqual([lead.font, lead.size, lead.x], ["F1", 10, LEFT]);
  const content = /stream\n([\s\S]*?)\nendstream/.exec(pdf.slice(pdf.indexOf("8 0 obj")))[1];
  assert.match(content, /0\.863 0\.914 0\.969 rg 56 \d+(\.\d+)? 483 [\d.]+ re f/, "the box's fill");
  assert.equal((content.match(/0\.043 0\.361 0\.678 rg [\d.]+ [\d.]+ 3\.5 3\.5 re f/g) ?? []).length, 2, "a square bullet per sentence");
});

test("a section longer than a third of a page starts where it falls, rather than leaving a page empty", () => {
  const pages = pagesOf(writePdf(doc({ sections: [plainSection("Long", 30), plainSection("Tall", 20)] })));
  const pageOf = (text) => pages.findIndex((runs) => runs.some((run) => run.text === text));
  assert.equal(pageOf("Tall"), 0, "it starts on the first page");
  assert.equal(pageOf("Tall row 19"), 1, "and continues on the next");
  assert.ok(pages[1].some((run) => run.text === "Tall (continued)"));
});

test("a short section moves whole rather than split; a longer one breaks with a (continued) heading", () => {
  const moved = pagesOf(writePdf(doc({ sections: [plainSection("Long", 30), plainSection("Short", 6)] })));
  const pageOf = (pages, text) => pages.findIndex((runs) => runs.some((run) => run.text === text));
  assert.equal(pageOf(moved, "Short"), 1, "the short section starts the next page");
  assert.equal(pageOf(moved, "Short row 5"), 1, "and stays together");
  assert.ok(!moved.flat().some((run) => run.text.endsWith("(continued)")));

  const split = pagesOf(writePdf(doc({ sections: [plainSection("Huge", 60)] })));
  assert.equal(split.length, 2);
  assert.equal(split[1][2].text, "Huge (continued)", "after the running header");
  assert.match(split[1][3].text, /^Huge row \d+$/);
  const rows = split.flat().filter((run) => /^Huge row \d+$/.test(run.text)).map((run) => run.text);
  assert.equal(rows.length, 60, "every row once");
});

// A section longer than a page can't move whole, so its heading could land
// at the very bottom of a page. Varying the space before it reaches that
// edge whatever the exact sizes are.
test("a heading is never left last on a page, even before a section longer than a page", () => {
  for (let filler = 20; filler <= 40; filler += 1) {
    const pages = pagesOf(writePdf(doc({ sections: [plainSection("Filler", filler), plainSection("Huge", 60)] })));
    pages.forEach((runs, index) => {
      const body = runs.filter((run) => run.y !== FOOTER_BASELINE);
      const last = body.at(-1);
      assert.ok(!(last.font === "F2" && last.size === 13), `filler ${filler}, page ${index + 1} ends with "${last.text}"`);
    });
  }
});

test("printable ASCII and line feeds only, the same bytes twice, and no date, author or producer", () => {
  const pdf = writePdf(doc());
  assert.match(pdf, /^[\n\x20-\x7e]+$/);
  assert.equal(writePdf(doc()), pdf);
  for (const name of ["CreationDate", "ModDate", "Producer", "Author", "Creator"]) assert.ok(!pdf.includes(name), name);
});

// Decision 0014 §5a: no JavaScript, actions, links, forms, attachments,
// images or encryption.
test("none of the active parts a PDF can have", () => {
  const pdf = writePdf(doc({ sections: [{ heading: "JavaScript", summary: ["/Launch here"], boxed: false, evidence: [], facts: [{ label: "/URI (Launch)", value: "/JS" }], notes: ["/OpenAction /AA"] }] }));
  const names = pdf.replace(/\((?:\\.|[^\\)])*\)/g, "()");
  for (const name of ["/JavaScript", "/JS", "/OpenAction", "/AA", "/Launch", "/URI", "/SubmitForm", "/AcroForm", "/Annots", "/EmbeddedFile", "/XObject", "/Encrypt", "/Filter"]) {
    assert.ok(!new RegExp(`${name.replace("/", "\\/")}\\b`).test(names), name);
  }
});

test("parentheses and the backslash are escaped in every string", () => {
  assert.equal(escapePdfText("a (b) c \\ d"), "a \\(b\\) c \\\\ d");
  const pdf = writePdf(doc({ title: "Title (draft)", sections: [{ heading: "Unbalanced ) and (", summary: [], boxed: false, evidence: [], facts: [], notes: [] }] }));
  assert.equal(readPdf(pdf)[6], "<< /Title (Title \\(draft\\)) >>");
  assert.ok(pagesOf(pdf)[0].some((run) => run.text === "Unbalanced ) and ("));
});

test("anything but printable ASCII text, or a malformed document, gives null", () => {
  const bad = [
    doc({ title: "Caf\u00e9" }),
    doc({ dataRead: 5 }),
    doc({ intro: "Tab\there" }),
    doc({ sections: [{ heading: "Curly \u2019", summary: [], boxed: false, evidence: [], facts: [], notes: [] }] }),
    doc({ sections: [{ heading: "H", summary: [], boxed: false, evidence: [], facts: [{ label: "Count", value: 5 }], notes: [] }] }),
    doc({ sections: [{ heading: "H", summary: [], boxed: false, evidence: [], facts: [null], notes: [] }] }),
    doc({ sections: [{ heading: "H", summary: [], boxed: false, evidence: [], facts: [], notes: ["Line\nfeed"] }] }),
    doc({ sections: [{ heading: "H", summary: ["Caf\u00e9"], boxed: false, evidence: [], facts: [], notes: [] }] }),
    doc({ sections: [{ heading: "H", summary: "One.", boxed: false, evidence: [], facts: [], notes: [] }] }),
    doc({ sections: [{ heading: "H", summary: [], facts: [], notes: [] }] }),
    doc({ sections: "none" }),
    null,
    "document"
  ];
  bad.forEach((input, index) => assert.equal(writePdf(input), null, `case ${index}`));
  assert.notEqual(writePdf(doc({ intro: null })), null, "no intro is fine");
});
