// Regression test over tests/fixtures/clobber-page.html: a page whose named
// elements shadow the `document` members the scanners use. The HTML
// Standard makes an <embed>, <form>, <iframe>, <img> or <object> with a
// matching name a property of document, over its built-in members
// ([LegacyOverrideBuiltIns]); here each one the page names becomes an own
// property of the fake document, as it would of the real one.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  loadScannerScripts,
  evaluate,
  parseElements,
  parseForms,
  fakeDocument,
  FakeElement,
  FakeHTMLFormElement
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";

const PAGE_URL = "http://localhost:8000/clobber-page.html";
const html = readFileSync(new URL("./fixtures/clobber-page.html", import.meta.url), "utf8");

// The names the page gives to elements the standard puts on document.
const NAMED = [...html.matchAll(/<(embed|form|iframe|img|object)\b[^>]*\bname="([^"]+)"/gi)].map(
  ([, tag, name]) => ({ tag: tag.toLowerCase(), name })
);

function scan({ clobbered }) {
  // The links get a box in the viewport, so the overlay scanner hit-tests
  // them through elementFromPoint.
  const anchors = parseElements(html, "a").map((anchor, i) =>
    Object.assign(anchor, { __tagName: "A", __rect: { left: 20, top: 20 + i * 40, width: 200, height: 20 } })
  );
  const { forms, controls } = parseForms(html, { baseURI: PAGE_URL, documentURL: PAGE_URL });
  const document = fakeDocument({
    url: PAGE_URL,
    anchors,
    forms,
    controls,
    interactive: anchors,
    elementFromPoint: (x, y) => anchors.find((anchor) => y >= anchor.__rect.top && y < anchor.__rect.top + anchor.__rect.height) ?? null
  });

  if (clobbered) {
    for (const { tag, name } of NAMED) {
      Object.defineProperty(document, name, {
        value: Object.assign(new FakeElement(), { __tagName: tag.toUpperCase() }),
        configurable: true
      });
    }
  }

  const sandbox = loadScannerScripts({
    location: new URL(PAGE_URL),
    HTMLFormElement: FakeHTMLFormElement,
    document
  });

  return evaluate(sandbox, "scanPage()");
}

test("the page shadows every document member the scanners use", () => {
  assert.deepEqual(NAMED.map(({ name }) => name).sort(), [
    "baseURI",
    "elementFromPoint",
    "querySelector",
    "querySelectorAll"
  ]);
});

test("a clobbered document scans exactly like an unclobbered one", () => {
  const plain = scan({ clobbered: false });

  // Preconditions, so the comparison covers every read: the links were
  // hit-tested, and the submit button's override has a destination.
  assert.equal(plain.hitTests.length, 2);
  assert.equal(plain.forms[0].submitters[0].destination.category, "cross-origin");
  assert.deepEqual(scan({ clobbered: true }), plain);
});

test("the scan finishes and finds the page's two known findings", () => {
  const findings = collectFindings(scan({ clobbered: true }));

  assert.deepEqual(
    findings.map(({ type, severity, count }) => ({ type, severity, count })),
    [
      { type: "text-destination-mismatch", severity: "medium", count: 1 },
      { type: "download-indicator-link", severity: "medium", count: 1 }
    ]
  );
});

// The relative link resolves only against the real base URL; a scanner
// reading document.baseURI here would get the <form name="baseURI">.
test("relative links resolve against the real base URL", () => {
  const invoice = scan({ clobbered: true }).links.find((link) => link.text === "The invoice");

  assert.equal(invoice.url.href, "http://localhost:8000/files/invoice.pdf.exe");
});
