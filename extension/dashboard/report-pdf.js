// A report as a PDF (decision 0014 §5a, amended 2026-10-28 for a designed
// layout). No lesson covers PDF; this follows the PDF 1.7 specification
// (ISO 32000-1:2008), sections cited where they decide something. Pure: no
// page, no browser call, no clock, so the same report gives the same bytes.
//
// What the file is:
//   - PDF 1.4, A4: a blue band with the title and the time the data was
//     read, "In short" in a light-blue box, each section's heading over a
//     rule with its summary under it, its facts as a two-column table with
//     shaded rows, its notes in italic beside a thin bar, and "Page n of m"
//     at the foot. The colours are the dashboard's;
//   - Helvetica, Helvetica-Bold and Helvetica-Oblique: standard 14 fonts,
//     which "shall be available to the conforming reader" (9.6.2.2), so
//     nothing is embedded. From PDF 1.5 a standard font without a width
//     table is deprecated (Table 111), hence 1.4;
//   - WinAnsiEncoding, under which code 39 is the straight ' that the text
//     has. The fonts' own StandardEncoding draws it as a curly quote (Annex
//     D);
//   - uncompressed and printable ASCII with "\n" line ends, so it has no
//     binary data and needs no binary comment line (7.5.2).
//
// What it never has: JavaScript, actions, links, forms, attachments,
// images, encryption, dates, an author or a producer. There's no code here
// that writes them; the band, the rules and the shading are filled
// rectangles and lines.
//
// Text is measured with Adobe's widths for these fonts (below) to wrap it
// and right-align the values.

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const LEFT = 56;
const RIGHT = PAGE_WIDTH - 56;
const CONTENT_WIDTH = RIGHT - LEFT;
const BAND_HEIGHT = 92;
const FIRST_TOP = PAGE_HEIGHT - BAND_HEIGHT - 14;
const NEXT_TOP = PAGE_HEIGHT - 62;
export const BODY_BOTTOM = 62;
const FOOTER_RULE = 48;
const FOOTER_BASELINE = 36;

const VALUE_WIDTH = 150;
const CELL_PADDING = 8;
const LABEL_WIDTH = CONTENT_WIDTH - VALUE_WIDTH - 3 * CELL_PADDING;
const ROW_LEADING = 12;
const ROW_PADDING = 3;
const NOTE_INDENT = 12;
const NOTE_LEADING = 12;
const LEAD_LEADING = 13.5;
const BOX_PADDING = 14;
const BOX_TEXT_INDENT = 12;

// The dashboard's light palette (dashboard.css), as PDF colours.
const COLORS = Object.freeze({
  accent: "0.043 0.361 0.678",
  text: "0.106 0.122 0.141",
  muted: "0.29 0.333 0.376",
  surface: "0.953 0.961 0.973",
  border: "0.773 0.8 0.831",
  bandText: "0.863 0.914 0.969",
  box: "0.863 0.914 0.969",
  white: "1 1 1"
});

// Advance widths, in thousandths of the font size, for printable ASCII (32
// to 126) under WinAnsiEncoding: from Adobe's Core 14 AFM files
// (Helvetica.afm and Helvetica-Bold.afm, version 002.000), as Apache PDFBox
// ships them, read by glyph name. Helvetica-Oblique's are Helvetica's.
// Every one matched macOS's Helvetica to within 1 unit (2026-10-28).
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584
];

// [resource name, base font, widths]
export const PDF_FONTS = Object.freeze({
  regular: Object.freeze(["F1", "Helvetica", HELVETICA]),
  bold: Object.freeze(["F2", "Helvetica-Bold", HELVETICA_BOLD]),
  italic: Object.freeze(["F3", "Helvetica-Oblique", HELVETICA])
});

const PRINTABLE = /^[\x20-\x7e]*$/;

// A number as PDF writes it: at most two decimals, no exponent.
const n = (value) => String(Math.round(value * 100) / 100);

export function textWidth(text, font, size) {
  let units = 0;
  for (let index = 0; index < text.length; index += 1) units += font[2][text.charCodeAt(index) - 32];
  return (units * size) / 1000;
}

// A literal string's text. Only parentheses and the backslash are special
// (7.3.4.2); the report model refuses the backslash, but it's escaped here
// too, so this file doesn't depend on that.
export function escapePdfText(text) {
  return text.replace(/[\\()]/g, (character) => `\\${character}`);
}

// `text` in lines no wider than `width`. A word wider than the line is cut
// into pieces, since on a page it would otherwise run off the edge.
export function wrapToWidth(text, font, size, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(/ +/).filter(Boolean)) {
    const pieces = [];
    let rest = word;
    while (textWidth(rest, font, size) > width) {
      let cut = rest.length - 1;
      while (cut > 1 && textWidth(rest.slice(0, cut), font, size) > width) cut -= 1;
      pieces.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    pieces.push(rest);
    for (const piece of pieces) {
      const joined = line === "" ? piece : `${line} ${piece}`;
      if (line !== "" && textWidth(joined, font, size) > width) {
        lines.push(line);
        line = piece;
      } else {
        line = joined;
      }
    }
  }
  if (line !== "" || lines.length === 0) lines.push(line);
  return lines;
}

function drawText(ops, text, font, size, color, x, y) {
  if (text === "") return;
  ops.push(`BT /${font[0]} ${n(size)} Tf ${color} rg ${n(x)} ${n(y)} Td (${escapePdfText(text)}) Tj ET`);
}

function fillRect(ops, color, x, y, width, height) {
  ops.push(`${color} rg ${n(x)} ${n(y)} ${n(width)} ${n(height)} re f`);
}

function rule(ops, color, x1, x2, y, lineWidth = 0.75) {
  ops.push(`${color} RG ${n(lineWidth)} w ${n(x1)} ${n(y)} m ${n(x2)} ${n(y)} l S`);
}

// --- The blocks: each has a height and draws itself from the top `y` it's given.

function headingBlock(text) {
  const size = 13;
  return {
    height: 12 + size + 9,
    draw(ops, top) {
      const baseline = top - 12 - size + 3;
      drawText(ops, text, PDF_FONTS.bold, size, COLORS.accent, LEFT, baseline);
      rule(ops, COLORS.border, LEFT, RIGHT, baseline - 6);
    }
  };
}

function factBlock(label, value, shaded) {
  const size = 10;
  const labelLines = wrapToWidth(label, PDF_FONTS.regular, size, LABEL_WIDTH);
  const valueLines = wrapToWidth(value, PDF_FONTS.bold, size, VALUE_WIDTH);
  const lines = Math.max(labelLines.length, valueLines.length);
  return {
    height: lines * ROW_LEADING + 2 * ROW_PADDING,
    draw(ops, top) {
      if (shaded) fillRect(ops, COLORS.surface, LEFT, top - this.height, CONTENT_WIDTH, this.height);
      const first = top - ROW_PADDING - size + 1;
      labelLines.forEach((line, index) => drawText(ops, line, PDF_FONTS.regular, size, COLORS.text, LEFT + CELL_PADDING, first - index * ROW_LEADING));
      valueLines.forEach((line, index) => {
        const x = RIGHT - CELL_PADDING - textWidth(line, PDF_FONTS.bold, size);
        drawText(ops, line, PDF_FONTS.bold, size, COLORS.text, x, first - index * ROW_LEADING);
      });
    }
  };
}

function noteBlock(text, spaceBefore) {
  const size = 9;
  const lines = wrapToWidth(text, PDF_FONTS.italic, size, CONTENT_WIDTH - NOTE_INDENT);
  const body = lines.length * NOTE_LEADING;
  return {
    height: spaceBefore + body + 2,
    draw(ops, top) {
      const start = top - spaceBefore;
      fillRect(ops, COLORS.border, LEFT + 2, start - body - 1, 2, body);
      lines.forEach((line, index) => drawText(ops, line, PDF_FONTS.italic, size, COLORS.muted, LEFT + NOTE_INDENT, start - (index + 1) * NOTE_LEADING + 3));
    }
  };
}

// A section's one-sentence summary, above its table.
function leadBlock(text) {
  const size = 10;
  const lines = wrapToWidth(text, PDF_FONTS.regular, size, CONTENT_WIDTH);
  return {
    height: lines.length * LEAD_LEADING + 6,
    draw(ops, top) {
      lines.forEach((line, index) => drawText(ops, line, PDF_FONTS.regular, size, COLORS.text, LEFT, top - (index + 1) * LEAD_LEADING + 3));
    }
  };
}

// "In short": a light-blue box with a bar down its left edge, its heading
// and a square bullet for each sentence.
function boxBlock(heading, sentences) {
  const size = 10;
  const items = sentences.map((sentence) => wrapToWidth(sentence, PDF_FONTS.regular, size, CONTENT_WIDTH - BOX_PADDING - BOX_TEXT_INDENT - 12));
  const lineCount = items.reduce((total, lines) => total + lines.length, 0);
  const body = 14 + 11 + 8 + lineCount * LEAD_LEADING + (items.length - 1) * 3 + 10;
  return {
    height: 10 + body,
    draw(ops, top) {
      const boxTop = top - 10;
      fillRect(ops, COLORS.box, LEFT, boxTop - body, CONTENT_WIDTH, body);
      fillRect(ops, COLORS.accent, LEFT, boxTop - body, 3, body);
      drawText(ops, heading, PDF_FONTS.bold, 11, COLORS.accent, LEFT + BOX_PADDING, boxTop - 14 - 11 + 3);
      let baseline = boxTop - 14 - 11 - 8;
      for (const lines of items) {
        lines.forEach((line, index) => {
          baseline -= LEAD_LEADING;
          if (index === 0) fillRect(ops, COLORS.accent, LEFT + BOX_PADDING, baseline + 2.5, 3.5, 3.5);
          drawText(ops, line, PDF_FONTS.regular, size, COLORS.text, LEFT + BOX_PADDING + BOX_TEXT_INDENT, baseline + 3);
        });
        baseline -= 3;
      }
    }
  };
}

// A reason quoted from the page (decision 0015 §3): normal text beside a
// thin blue bar, so it reads as evidence, not as one of our notes.
function evidenceBlock(text, spaceBefore) {
  const size = 9.5;
  const lines = wrapToWidth(`Reason: ${text}`, PDF_FONTS.regular, size, CONTENT_WIDTH - NOTE_INDENT);
  const body = lines.length * NOTE_LEADING;
  return {
    height: spaceBefore + body + 2,
    draw(ops, top) {
      const start = top - spaceBefore;
      fillRect(ops, COLORS.accent, LEFT + 2, start - body - 1, 2, body);
      lines.forEach((line, index) => drawText(ops, line, PDF_FONTS.regular, size, COLORS.text, LEFT + NOTE_INDENT, start - (index + 1) * NOTE_LEADING + 3));
    }
  };
}

function introBlock(text) {
  const size = 9;
  const lines = wrapToWidth(text, PDF_FONTS.italic, size, CONTENT_WIDTH);
  return {
    height: lines.length * NOTE_LEADING,
    draw(ops, top) {
      lines.forEach((line, index) => drawText(ops, line, PDF_FONTS.italic, size, COLORS.muted, LEFT, top - (index + 1) * NOTE_LEADING + 3));
    }
  };
}

// Each section as { heading, blocks }: "In short" is one box with its
// heading inside, so it has no heading of its own.
function sectionsOf(document) {
  return document.sections.map((section) => {
    if (section.boxed) return { heading: null, blocks: [boxBlock(section.heading, section.summary)] };
    const blocks = section.summary.map(leadBlock);
    section.facts.forEach((fact, index) => blocks.push(factBlock(fact.label, fact.value, index % 2 === 0)));
    section.evidence.forEach((reason, index) => blocks.push(evidenceBlock(reason, index === 0 ? 6 : 3)));
    section.notes.forEach((note, index) => blocks.push(noteBlock(note, index === 0 ? 6 : 4)));
    return { heading: section.heading, blocks };
  });
}

// A section this short moves whole to the next page rather than split. A
// longer one would leave most of a page empty if it moved (a ten-reason
// finding did), so it starts where it falls.
const MOVE_WHOLE_MAX = (NEXT_TOP - BODY_BOTTOM) / 3;

// The blocks placed on pages: [[{ block, top }]]. A short section is never
// split: it moves whole to the next page. A longer one breaks between
// blocks, and its heading repeats with "(continued)". A heading is never
// left last on a page.
export function layOut(intro, sections) {
  const pages = [[]];
  let top = FIRST_TOP;
  const room = () => top - BODY_BOTTOM;
  const started = () => pages.at(-1).length > 0;
  const newPage = () => {
    pages.push([]);
    top = NEXT_TOP;
  };
  const place = (block) => {
    pages.at(-1).push({ block, top });
    top -= block.height;
  };

  if (intro !== null) place(intro);
  for (const section of sections) {
    const heading = section.heading === null ? null : headingBlock(section.heading);
    const total = (heading?.height ?? 0) + section.blocks.reduce((sum, block) => sum + block.height, 0);
    if (started() && total > room() && total <= MOVE_WHOLE_MAX) newPage();
    if (heading !== null) {
      if (started() && heading.height + (section.blocks[0]?.height ?? 0) > room()) newPage();
      place(heading);
    }
    for (const block of section.blocks) {
      if (started() && block.height > room()) {
        newPage();
        if (section.heading !== null) place(headingBlock(`${section.heading} (continued)`));
      }
      place(block);
    }
  }
  return pages;
}

function pageContent(document, placed, number, count) {
  const ops = [];
  if (number === 1) {
    fillRect(ops, COLORS.accent, 0, PAGE_HEIGHT - BAND_HEIGHT, PAGE_WIDTH, BAND_HEIGHT);
    drawText(ops, "WebSentinel", PDF_FONTS.bold, 10, COLORS.bandText, LEFT, PAGE_HEIGHT - 28);
    drawText(ops, document.title, PDF_FONTS.bold, 22, COLORS.white, LEFT, PAGE_HEIGHT - 55);
    drawText(ops, document.dataRead, PDF_FONTS.regular, 9.5, COLORS.bandText, LEFT, PAGE_HEIGHT - 76);
  } else {
    drawText(ops, "WebSentinel", PDF_FONTS.bold, 8.5, COLORS.accent, LEFT, PAGE_HEIGHT - 42);
    drawText(ops, document.title, PDF_FONTS.regular, 8.5, COLORS.muted, LEFT + textWidth("WebSentinel", PDF_FONTS.bold, 8.5) + 8, PAGE_HEIGHT - 42);
    rule(ops, COLORS.border, LEFT, RIGHT, PAGE_HEIGHT - 50);
  }
  for (const { block, top } of placed) block.draw(ops, top);

  rule(ops, COLORS.border, LEFT, RIGHT, FOOTER_RULE, 0.5);
  drawText(ops, `WebSentinel - ${document.title}`, PDF_FONTS.regular, 8, COLORS.muted, LEFT, FOOTER_BASELINE);
  const pageText = `Page ${number} of ${count}`;
  drawText(ops, pageText, PDF_FONTS.regular, 8, COLORS.muted, RIGHT - textWidth(pageText, PDF_FONTS.regular, 8), FOOTER_BASELINE);
  return ops.join("\n");
}

function isPrintable(value) {
  return typeof value === "string" && PRINTABLE.test(value);
}

function isDocument(document) {
  return (
    document !== null &&
    typeof document === "object" &&
    isPrintable(document.title) &&
    isPrintable(document.dataRead) &&
    (document.intro === null || isPrintable(document.intro)) &&
    Array.isArray(document.sections) &&
    document.sections.every(
      (section) =>
        section !== null &&
        typeof section === "object" &&
        isPrintable(section.heading) &&
        Array.isArray(section.summary) &&
        section.summary.every(isPrintable) &&
        typeof section.boxed === "boolean" &&
        Array.isArray(section.facts) &&
        section.facts.every((fact) => fact !== null && typeof fact === "object" && isPrintable(fact.label) && isPrintable(fact.value)) &&
        Array.isArray(section.evidence) &&
        section.evidence.every(isPrintable) &&
        Array.isArray(section.notes) &&
        section.notes.every(isPrintable)
    )
  );
}

function font([, name]) {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
}

// `document`: { title, dataRead, intro (text or null), sections: [{
// heading, summary, boxed, facts: [{ label, value }], evidence, notes }] },
// every text
// printable ASCII and every value text. `boxed` sets the summary as the "In
// short" box. Returns the PDF as a string of printable
// ASCII and "\n", or null for anything else.
export function writePdf(document) {
  if (!isDocument(document)) return null;

  const pages = layOut(document.intro === null ? null : introBlock(document.intro), sectionsOf(document));
  // Objects 1 to 6, then a page and its content for each page.
  const pageNumber = (index) => 7 + index * 2;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Lang (en) >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${pageNumber(index)} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    font(PDF_FONTS.regular),
    font(PDF_FONTS.bold),
    font(PDF_FONTS.italic),
    `<< /Title (${escapePdfText(document.title)}) >>`
  ];
  pages.forEach((placed, index) => {
    const content = pageContent(document, placed, index + 1, pages.length);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${pageNumber(index) + 1} 0 R >>`,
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
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}
