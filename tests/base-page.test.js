// Regression test over tests/fixtures/base-page.html, the manual smoke-test
// page for destinations on a page with a <base href> element. Runs the real
// scanner files, collectFindings() and the risk engine, and asserts what the
// page's expected popup and full-report boxes say. If one changes, change both.
//
// The fake DOM doesn't parse <base>, so the base URL is passed in by hand;
// the first test checks it matches the fixture's own element.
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
  FakeHTMLFormElement
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

const PAGE_URL = "http://localhost:8000/base-page.html";
const BASE_URL = "https://collector.example/x/";
const html = readFileSync(new URL("./fixtures/base-page.html", import.meta.url), "utf8");
const anchors = parseElements(html, "a");
const { forms: formElements, controls } = parseForms(html, { baseURI: BASE_URL, documentURL: PAGE_URL });

const sandbox = loadScannerScripts({
  HTMLFormElement: FakeHTMLFormElement,
  location: new URL(PAGE_URL),
  document: fakeDocument({ url: PAGE_URL, baseURI: BASE_URL, anchors, forms: formElements, controls })
});

const scan = evaluate(sandbox, "scanPage()");
const findings = collectFindings(scan);

test("the fixture's <base> element is the one this test models", () => {
  assert.ok(html.includes(`<base href="${BASE_URL}">`));
});

test("relative URLs resolve against the base", () => {
  assert.equal(scan.links[0].url.href, "https://collector.example/x/partner");
  assert.equal(scan.forms[0].action, "https://collector.example/x/signin");
});

test("findings match the expected popup", () => {
  assert.deepEqual(scan.page, { host: "localhost:8000", protocol: "http:" });
  assert.deepEqual(
    [scan.links.length, scan.buttons.length, scan.forms.length, scan.iframes.length],
    [2, 0, 2, 0]
  );
  assert.deepEqual(
    findings.map(({ type, severity, count, reasons }) => ({ type, severity, count, reasons })),
    [
      {
        type: "new-tab-opener-access",
        severity: "low",
        count: 1,
        reasons: [
          'The link opens collector.example in a new tab with rel="opener", giving that page a window.opener reference back to this one. Browsers withhold that reference from target="_blank" links unless the page opts in like this.'
        ]
      },
      {
        type: "sensitive-form-other-host",
        severity: "medium",
        count: 1,
        reasons: [
          'The form declares a password field, and its action resolves to "collector.example", not to this page\'s host "localhost".'
        ]
      }
    ]
  );
  assert.equal(calculateRisk(findings).score, 35);
});
