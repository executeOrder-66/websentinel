// Regression test over tests/fixtures/smoke-page.html -- the same page used
// for the manual browser smoke tests recorded in docs/phases.md.
//
// Runs the real scanner files (loaded as classic scripts in manifest order),
// the real collectFindings(), and the real risk engine over the fixture's own
// links, and asserts what the popup showed in Brave on 2026-09-29. The
// fixture's "Expected popup" box describes the same numbers for a human; if a
// change moves one, update both.
//
// The page URL is fixed at http://localhost:8000/smoke-page.html, where the
// manual test serves it. That matters: relative links pick up the port,
// which the explicit-port heuristic reports.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadScannerScripts, evaluate, parseElements } from "./helpers/content-script-sandbox.js";
import { collectFindings, LINK_RULES } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

const PAGE_URL = "http://localhost:8000/smoke-page.html";
const html = readFileSync(new URL("./fixtures/smoke-page.html", import.meta.url), "utf8");
const anchors = parseElements(html, "a");

const sandbox = loadScannerScripts({
  location: { host: "localhost:8000", protocol: "http:" },
  document: {
    baseURI: PAGE_URL,
    URL: PAGE_URL,
    querySelectorAll: (selector) => (selector === "a" ? anchors : [])
  }
});

const links = evaluate(sandbox, "scanLinks()");
const findings = collectFindings({ links });
const risk = calculateRisk(findings);

test("the scanner sees every link on the fixture page", () => {
  assert.equal(links.length, 31);
});

test("findings match what the popup showed, type by type", () => {
  assert.deepEqual(
    findings.map(({ type, severity, count, reasons }) => ({
      type,
      severity,
      count,
      reasonCount: reasons.length
    })),
    [
      { type: "suspicious-url-structure", severity: "high", count: 9, reasonCount: 8 },
      { type: "text-destination-mismatch", severity: "medium", count: 3, reasonCount: 3 },
      { type: "download-indicator-link", severity: "high", count: 5, reasonCount: 7 },
      { type: "new-tab-opener-access", severity: "low", count: 1, reasonCount: 1 }
    ]
  );
});

test("the score caps at 100 from a raw total of 115", () => {
  assert.equal(findings.reduce((total, finding) => total + finding.score, 0), 115);
  assert.equal(risk.score, 100);
});

test("the lookalike and double-extension cases produce their specific reasons", () => {
  const byType = Object.fromEntries(findings.map((finding) => [finding.type, finding]));

  assert.ok(
    byType["text-destination-mismatch"].reasons.includes(
      'The link text reads "paypal.com", but the destination host is "paypal.com.evil.example".'
    )
  );
  assert.equal(
    byType["download-indicator-link"].reasons.at(-1),
    'The destination file name "invoice.pdf.exe" puts a document-style extension (".pdf") before an executable one (".exe").'
  );
});

// Checked link by link rather than inferred from the totals above: a control
// that started firing could otherwise hide behind a finding type that was
// already present.
test("no control link trips any rule", () => {
  const controls = anchors
    .map((anchor, index) => ({ anchor, link: links[index] }))
    .filter(({ anchor }) => anchor.hasAttribute("data-control"));

  assert.equal(controls.length, 15);

  for (const { link } of controls) {
    for (const rule of LINK_RULES) {
      assert.equal(
        rule(link),
        null,
        `${rule.name} fired on control link ${JSON.stringify(link.text)}`
      );
    }
  }
});
