// Tests for extension/dashboard/report-pdf.js, the PDF writer (decision
// 0014 §5a), against the rules of the PDF 1.7 specification it cites. A
// small reader below checks the file's structure: every byte offset the
// cross-reference table gives, every stream's length, the page tree. An
// independent reader (macOS's PDFKit) is run at build time and recorded in
// docs/phases.md, since it runs only on a Mac.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { writePdf, paginate, escapePdfText, LINES_PER_PAGE } from "../extension/dashboard/report-pdf.js";

const plain = (text) => ({ text, bold: false });
const bold = (text) => ({ text, bold: true });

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
    const end = pdf.indexOf("\nendobj\n", offset);
    objects[number] = pdf.slice(offset + header.length, end);
  }
  const trailer = /trailer\n<< \/Size (\d+) \/Root 1 0 R \/Info 5 0 R >>\n/.exec(pdf);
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

function pagesOf(pdf) {
  const objects = readPdf(pdf);
  const kids = /\/Kids \[([^\]]*)\] \/Count (\d+)/.exec(objects[2]);
  const pageNumbers = kids[1].split(" 0 R").map((part) => part.trim()).filter(Boolean).map(Number);
  assert.equal(pageNumbers.length, Number(kids[2]));
  return pageNumbers.map((number) => {
    const page = objects[number];
    assert.match(page, /^<< \/Type \/Page \/Parent 2 0 R \/MediaBox \[0 0 595 842\] /);
    const contents = Number(/\/Contents (\d+) 0 R/.exec(page)[1]);
    return streamOf(objects[contents]);
  });
}

const shownText = (content) => [...content.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((match) => match[1].replace(/\\(.)/g, "$1"));

test("a one-page PDF: the catalog, two standard fonts in WinAnsiEncoding, the title, the lines and the foot", () => {
  const pdf = writePdf([bold("Session Activity Report"), plain("======="), plain(""), plain("  Scans: 1")], "Session Activity Report");
  const objects = readPdf(pdf);
  assert.equal(objects[1], "<< /Type /Catalog /Pages 2 0 R /Lang (en) >>");
  assert.equal(objects[3], "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
  assert.equal(objects[4], "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>");
  assert.equal(objects[5], "<< /Title (Session Activity Report) >>");

  const [content] = pagesOf(pdf);
  assert.deepEqual(shownText(content), ["Session Activity Report", "=======", "  Scans: 1", "Page 1 of 1"]);
  assert.match(content, /\/F2 9 Tf\n\(Session Activity Report\) Tj\nT\*\n\/F1 9 Tf\n\(=======\) Tj\nT\*\nT\*\n\(  Scans: 1\) Tj/, "bold, then plain, and a blank line is a line feed");
});

test("printable ASCII and line feeds only, the same bytes twice, and no date, author or producer", () => {
  const lines = [bold("Title"), plain("Line (with) parens")];
  const pdf = writePdf(lines, "Title");
  assert.match(pdf, /^[\n\x20-\x7e]+$/);
  assert.equal(writePdf(lines, "Title"), pdf);
  for (const name of ["CreationDate", "ModDate", "Producer", "Author", "Creator"]) assert.ok(!pdf.includes(name), name);
});

// Decision 0014 §5a: no JavaScript, actions, links, forms, attachments,
// images or encryption.
test("none of the active parts a PDF can have", () => {
  const pdf = writePdf(Array.from({ length: 150 }, (_, index) => (index % 10 === 0 ? bold(`Heading ${index}`) : plain(`Line ${index} (JavaScript) /URI`))), "Title");
  const names = pdf.replace(/\((?:\\.|[^\\)])*\)/g, "()");
  for (const name of ["/JavaScript", "/JS", "/OpenAction", "/AA", "/Launch", "/URI", "/SubmitForm", "/AcroForm", "/Annots", "/EmbeddedFile", "/XObject", "/Encrypt", "/Filter"]) {
    assert.ok(!new RegExp(`${name.replace("/", "\\/")}\\b`).test(names), name);
  }
});

test("parentheses and the backslash are escaped in every string", () => {
  assert.equal(escapePdfText("a (b) c \\ d"), "a \\(b\\) c \\\\ d");
  const pdf = writePdf([plain("Unbalanced ) and ( and (pair)")], "Title (draft)");
  const objects = readPdf(pdf);
  assert.equal(objects[5], "<< /Title (Title \\(draft\\)) >>");
  assert.deepEqual(shownText(pagesOf(pdf)[0]).slice(0, 1), ["Unbalanced ) and ( and (pair)"]);
});

test("pages: 64 lines each, no blank line at the top, a heading kept with what follows, and Page n of m", () => {
  assert.equal(LINES_PER_PAGE, 64);
  const lines = Array.from({ length: 150 }, (_, index) => plain(`Line ${index}`));
  const pages = pagesOf(writePdf(lines, "Title"));
  assert.equal(pages.length, 3);
  assert.deepEqual(pages.map((content) => shownText(content).at(-1)), ["Page 1 of 3", "Page 2 of 3", "Page 3 of 3"]);
  assert.deepEqual(pages.map((content) => shownText(content).length - 1), [64, 64, 22]);

  const blankAtBreak = paginate([...Array.from({ length: 64 }, (_, index) => plain(`L${index}`)), plain(""), plain("Next")]);
  assert.equal(blankAtBreak[1][0].text, "Next");
  assert.deepEqual(paginate([plain(""), plain(""), plain("First")]), [[plain("First")]], "nor the first page");

  const headingLast = paginate([...Array.from({ length: 63 }, (_, index) => plain(`L${index}`)), bold("Heading"), plain("Its line")]);
  assert.deepEqual(headingLast.map((page) => page.length), [63, 2]);
  assert.equal(headingLast[1][0].text, "Heading");
  assert.deepEqual(paginate([...Array.from({ length: 63 }, () => plain("L")), bold("Last line")]).length, 1, "a heading with nothing after it stays");

  assert.deepEqual(pagesOf(writePdf([], "Empty")).map((content) => shownText(content)), [["Page 1 of 1"]], "no lines still makes one page");
});

test("anything but printable ASCII, or a line that isn't { text, bold }, gives null", () => {
  for (const lines of [[plain("Curly ’")], [plain("Tab\t")], [plain("Line\nfeed")], [{ text: "x" }], [{ text: 1, bold: false }], [null], "lines", null]) {
    assert.equal(writePdf(lines, "Title"), null, JSON.stringify(lines));
  }
  assert.equal(writePdf([plain("x")], "Café"), null);
  assert.equal(writePdf([plain("x")], 5), null);
});
