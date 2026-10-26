// A report's plain-text lines as a PDF (decision 0014 §5a). No lesson
// covers PDF; this follows the PDF 1.7 specification (ISO 32000-1:2008),
// sections cited where they decide something. Pure: no page, no browser call,
// no clock, so the same lines give the same bytes.
//
// What the file is:
//   - PDF 1.4, A4, the lines in Courier and the title and headings in
//     Courier-Bold, 9 points, "Page n of m" at the foot;
//   - the standard 14 fonts "shall be available to the conforming reader"
//     (9.6.2.2), so nothing is embedded, and from PDF 1.5 a standard font
//     without a width table is deprecated (Table 111), hence 1.4;
//   - WinAnsiEncoding, under which code 39 is the straight ' that the text
//     has. Courier's own StandardEncoding draws it as a curly quote (Annex
//     D);
//   - uncompressed and printable ASCII with "\n" line ends, so it has no
//     binary data and needs no binary comment line (7.5.2).
//
// What it never has: JavaScript, actions, links, forms, attachments,
// images, encryption, dates, an author or a producer. There's no code here
// that writes them.

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 72;
const FONT_SIZE = 9;
const LEADING = 11;
const FOOTER_SIZE = 8;
const FOOTER_BASELINE = 40;
const FIRST_BASELINE = PAGE_HEIGHT - MARGIN;

// 64: the first baseline 1 inch from the top, the last no lower than 1
// inch from the bottom. Courier is 0.6 em wide, so 80 columns at 9 points
// are 432 points, inside A4's 451 and US Letter's 468 between margins.
export const LINES_PER_PAGE = Math.floor((FIRST_BASELINE - MARGIN) / LEADING) + 1;

const PRINTABLE = /^[\x20-\x7e]*$/;

// A literal string's text. Only parentheses and the backslash are special
// (7.3.4.2); the report model refuses the backslash, but it's escaped here
// too, so this file doesn't depend on that.
export function escapePdfText(text) {
  return text.replace(/[\\()]/g, (character) => `\\${character}`);
}

// The lines split into pages. A page doesn't start with a blank line, and
// a bold line (the title, a heading) isn't left last on a page when a line
// follows it.
export function paginate(lines) {
  const pages = [];
  let page = [];
  lines.forEach((line, index) => {
    if (page.length === 0 && line.text === "") return;
    const room = LINES_PER_PAGE - page.length;
    if (room === 0 || (room === 1 && line.bold && index + 1 < lines.length)) {
      pages.push(page);
      page = [];
      if (line.text === "") return;
    }
    page.push(line);
  });
  if (page.length > 0 || pages.length === 0) pages.push(page);
  return pages;
}

function pageContent(lines, number, count) {
  const operators = ["BT", `/F1 ${FONT_SIZE} Tf`, `${LEADING} TL`, `${MARGIN} ${FIRST_BASELINE} Td`];
  let bold = false;
  lines.forEach((line, index) => {
    if (index > 0) operators.push("T*");
    if (line.text === "") return;
    if (line.bold !== bold) {
      operators.push(`/${line.bold ? "F2" : "F1"} ${FONT_SIZE} Tf`);
      bold = line.bold;
    }
    operators.push(`(${escapePdfText(line.text)}) Tj`);
  });
  operators.push("ET", "BT", `/F1 ${FOOTER_SIZE} Tf`, `${MARGIN} ${FOOTER_BASELINE} Td`, `(Page ${number} of ${count}) Tj`, "ET");
  return operators.join("\n");
}

function font(name) {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
}

// `lines`: [{ text, bold }], each text printable ASCII. Returns the PDF as a
// string of printable ASCII and "\n", or null for anything else.
export function writePdf(lines, title) {
  if (!Array.isArray(lines) || typeof title !== "string" || !PRINTABLE.test(title)) return null;
  for (const line of lines) {
    if (line === null || typeof line !== "object" || typeof line.text !== "string" || !PRINTABLE.test(line.text) || typeof line.bold !== "boolean") return null;
  }

  const pages = paginate(lines);
  // Objects 1 to 5, then a page and its content for each page.
  const pageNumber = (index) => 6 + index * 2;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Lang (en) >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${pageNumber(index)} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    font("Courier"),
    font("Courier-Bold"),
    `<< /Title (${escapePdfText(title)}) >>`
  ];
  pages.forEach((page, index) => {
    const content = pageContent(page, index + 1, pages.length);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageNumber(index) + 1} 0 R >>`,
      // The "\n" before endstream isn't part of the stream's length (7.3.8.1).
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
    );
  });

  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const offset = out.length;
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });

  // Each entry is exactly 20 bytes, ending in a space and a line feed (7.5.4).
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}
