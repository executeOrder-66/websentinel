// Tests for extension/models/page-text.js: text a page chose, made fit for a
// report (decision 0015 §3).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { preparePageText, isPageText, MAX_PAGE_TEXT_LENGTH } from "../extension/models/page-text.js";

test("every character outside printable ASCII is written as its code", () => {
  const cases = [
    ["invoice\u202Efdp.exe", "invoice[U+202E]fdp[.]exe", "right-to-left override (MITRE ATT&CK T1036.002)"],
    ["a\u202Ab\u202Bc\u202Cd\u202De", "a[U+202A]b[U+202B]c[U+202C]d[U+202D]e", "embeddings and overrides"],
    ["a\u2066b\u2067c\u2068d\u2069e", "a[U+2066]b[U+2067]c[U+2068]d[U+2069]e", "isolates"],
    ["a\u200Eb\u200Fc\u061Cd", "a[U+200E]b[U+200F]c[U+061C]d", "direction marks"],
    ["zero\u200Bwidth\u200C\u200D\u2060\uFEFF", "zero[U+200B]width[U+200C][U+200D][U+2060][U+FEFF]", "zero-width"],
    ["p\u0430yp\u0430l", "p[U+0430]yp[U+0430]l", "Cyrillic lookalike letters"],
    ["\u03BFk", "[U+03BF]k", "a Greek lookalike"],
    ["smile \u{1F600}", "smile [U+1F600]", "an emoji, as one code point"],
    ["\u001b[31mred", "[U+001B][31mred", "a terminal escape"],
    ["a\u0000b\u007fc", "a[U+0000]b[U+007F]c", "NUL and DEL"],
    ["caf\u00E9", "caf[U+00E9]", "an accented letter"],
    ["no\u00A0break", "no[U+00A0]break", "a no-break space"]
  ];
  for (const [raw, expected, what] of cases) assert.equal(preparePageText(raw), expected, what);
});

test("whitespace runs become one space, and the ends are trimmed", () => {
  assert.equal(preparePageText("  a \t\n\r b\f\vc  "), "a b c");
  assert.equal(preparePageText("a\u2028b"), "a[U+2028]b", "a Unicode line separator isn't whitespace here: it's shown");
  // String.prototype.trim() counts these as whitespace, and would drop them.
  assert.equal(preparePageText("\uFEFFstart end\u00A0"), "[U+FEFF]start end[U+00A0]");
  assert.equal(preparePageText(" \u3000 "), "[U+3000]");
});

test("addresses are defanged so no reader turns them into links", () => {
  const cases = [
    ["www.evil.example", "www[.]evil[.]example"],
    ["see https://Evil.Example/x", "see hxxps://Evil[.]Example/x"],
    ["HTTP://a.b and http://c.d", "hxxp://a[.]b and hxxp://c[.]d"],
    ["mail user@evil.example", "mail user[@]evil[.]example"],
    ["numeric address (192.168.0.1)", "numeric address (192[.]168[.]0[.]1)"],
    ["report.pdf.exe", "report[.]pdf[.]exe"],
    ["xn--pypal-4ve.com", "xn--pypal-4ve[.]com"]
  ];
  for (const [raw, expected] of cases) assert.equal(preparePageText(raw), expected, raw);
  for (const kept of ["opacity 0.02", "within 250 ms", '".exe"', "localhost:8000", "e g"]) assert.equal(preparePageText(kept), kept, kept);
});

// Decision 0041 (F10): a long text keeps its start and its end, so a
// reason's explanation, which comes last, stays.
test("over 300 characters, shortened in the middle: the first 148 and the last 149, with ... between", () => {
  const long = preparePageText(`${"s".repeat(2000)}${"e".repeat(3000)}`);
  assert.equal(long, `${"s".repeat(148)}...${"e".repeat(149)}`);
  assert.equal(long.length, MAX_PAGE_TEXT_LENGTH);
  assert.equal(preparePageText("y".repeat(300)), "y".repeat(300), "300 is kept whole");
  assert.equal(preparePageText("y".repeat(301)), `${"y".repeat(148)}...${"y".repeat(149)}`, "301 is shortened");
});

test("a long file name's reason keeps its explanation", () => {
  const reason = `The suggested file name "${"a".repeat(400)}.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.`;
  const shown = preparePageText(reason);
  assert.equal(shown.length, MAX_PAGE_TEXT_LENGTH);
  assert.ok(shown.startsWith('The suggested file name "aaa'));
  assert.ok(shown.endsWith('aaa[.]pdf[.]exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.'));
  assert.match(shown, /a\.\.\.a/);
});

test("neither side of the cut keeps half a code or a defanged dot", () => {
  const codes = preparePageText("\u202E".repeat(100));
  assert.ok(codes.length <= MAX_PAGE_TEXT_LENGTH);
  assert.match(codes, /^(\[U\+202E\])+\.\.\.(\[U\+202E\])+$/, "whole codes only");
  // "[.]" pieces across both cuts: "a.b" defangs to "a[.]b".
  const dots = preparePageText("a.b".repeat(200));
  assert.doesNotMatch(dots, /^\.|\[\.$|\[\.\.\.|\.\.\.\.\]|\.\.\.\]/, dots.slice(140, 160));
  for (const piece of dots.split("...")) assert.match(piece, /^(a\[\.\]b|b|a|\[\.\]b)*$/);
  // A literal bracket far from the cut is the page's own text and stays.
  const literal = preparePageText(`[${"q".repeat(400)}]`);
  assert.ok(literal.startsWith("[q") && literal.endsWith("q]"));
});

test("nothing, or something that isn't text, is null", () => {
  for (const raw of [null, undefined, 5, {}, [], "", "   \n\t "]) assert.equal(preparePageText(raw), null, String(raw));
});

// The report model accepts page text only if preparing it again changes
// nothing, so preparation must be idempotent.
test("preparing twice changes nothing, and the result is always printable ASCII", () => {
  const samples = [];
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const alphabet = ["a", "Z", "0", ".", "@", "/", ":", "h", "t", "p", "s", "w", " ", "\t", "[", "]", "+", "\u202E", "\u0430", "\u{1F600}", "\u0000", "\u200B", "\""];
  for (let n = 0; n < 2000; n += 1) {
    const length = Math.floor(random() * 60);
    samples.push(Array.from({ length }, () => alphabet[Math.floor(random() * alphabet.length)]).join(""));
  }
  samples.push("http://www.a.b/c@d.e", "x".repeat(400), "\u202E".repeat(200), "1.2.3.4.5");
  for (const raw of samples) {
    const once = preparePageText(raw);
    if (once === null) continue;
    assert.ok(isPageText(once), JSON.stringify(raw));
    assert.equal(preparePageText(once), once, JSON.stringify(raw));
  }
});
