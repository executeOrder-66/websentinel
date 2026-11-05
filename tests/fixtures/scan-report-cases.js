// The page scan report fixture's links (decision 0015 §7). Shared by
// scan-report-page.html, which makes a link for each, and
// tests/scan-report-fixture.test.js, which runs the real scanner and rules
// over the same links. Change them here and both follow.
//
// Each `download` name is text a page chose, ending in ".pdf.exe" so the
// "misleading file name" rule quotes it in a reason. Every link to a file
// goes to files/setup, a line of plain text, so nothing here is a program.
// The hidden characters are written as \u escapes, never raw.

const SCAN_REPORT_CASES = [
  { id: "named", text: "paypal.com", href: "https://www.evil.example/sign-in" },
  { id: "override", text: "Quarterly report", href: "files/setup", download: "report\u202Ecod.pdf.exe" },
  { id: "image", text: "Statement", href: "files/setup", download: "![i](http://localhost:8000/beacon.png).pdf.exe" },
  { id: "link", text: "Invoice", href: "files/setup", download: "[click](http://localhost:8000/beacon-link).pdf.exe" },
  { id: "html", text: "Receipt", href: "files/setup", download: "<img src=http://localhost:8000/beacon-html.png>.pdf.exe" },
  { id: "escape", text: "Red", href: "files/setup", download: "\u001b[31mred.pdf.exe" },
  { id: "lookalike", text: "Pay", href: "files/setup", download: "p\u0430ypal.pdf.exe" },
  { id: "long", text: "Long", href: "files/setup", download: `${"a".repeat(400)}.pdf.exe` },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `extra-${n}`, text: `Extra ${n}`, href: "files/setup", download: `invoice-${n}.pdf.exe` })),
  { id: "numeric", text: "Numeric address", href: "http://127.0.0.1:8080/admin" }
];
