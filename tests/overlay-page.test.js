// Regression test over tests/fixtures/overlay-page.html's cases, which live
// in tests/fixtures/overlay-cases.js so the page and this test read the same
// definitions (decision 0003 §3).
//
// The browser lays a case out from CSS; here each case's lengths are
// resolved against a 1280x720 viewport and handed to the real scanner as
// fake elements, then the real collectFindings() runs. What this can't
// check is anything layout decides: stacking, visibility, hit testing. The
// page's own status line reports those in the browser, and the Brave smoke
// test reads it.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScannerScripts, evaluate, fakeDocument } from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";

const PAGE_URL = "http://localhost:8000/overlay-page.html";
const VIEWPORT = { innerWidth: 1280, innerHeight: 720 };
const html = readFileSync(new URL("./fixtures/overlay-page.html", import.meta.url), "utf8");
const casesSource = readFileSync(new URL("./fixtures/overlay-cases.js", import.meta.url), "utf8");

const casesContext = vm.createContext({});
vm.runInContext(casesSource, casesContext);
const CASES = JSON.parse(JSON.stringify(vm.runInContext("OVERLAY_CASES", casesContext)));

// "100vw" -> 1280, "95vh" -> 684, "20px" -> 20.
function length(value) {
  const match = /^(-?[\d.]+)(vw|vh|px)$/.exec(value);
  assert.ok(match, `unsupported length ${value}`);
  const number = Number(match[1]);
  return { vw: (number * VIEWPORT.innerWidth) / 100, vh: (number * VIEWPORT.innerHeight) / 100, px: number }[match[2]];
}

function overlayElement(spec) {
  const element = {
    __tagName: (spec.tag ?? "div").toUpperCase(),
    __rect: { left: length(spec.left), top: length(spec.top), width: length(spec.width), height: length(spec.height) },
    __style: { opacity: spec.opacity, pointerEvents: spec.pointerEvents, visibility: spec.visibility ?? "visible" }
  };

  // The case's <input name="getBoundingClientRect"> and name="tagName",
  // which a real form exposes as properties of itself.
  if (spec.clobber) {
    element.getBoundingClientRect = { tagName: "INPUT", name: "getBoundingClientRect" };
    element.tagName = { tagName: "INPUT", name: "tagName" };
  }

  return element;
}

function scanCase(testCase) {
  const button = { __tagName: "BUTTON", __rect: { left: 590, top: 340, width: 100, height: 40 } };
  const elements = testCase.overlay ? [button, overlayElement(testCase.overlay)] : [button];
  const sandbox = loadScannerScripts({
    location: new URL(`${PAGE_URL}?case=${testCase.id}`),
    window: VIEWPORT,
    document: fakeDocument({ url: `${PAGE_URL}?case=${testCase.id}`, elements })
  });

  return collectFindings(evaluate(sandbox, "scanPage()"));
}

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="overlay-cases.js"') < html.indexOf("const chosen ="));
});

// Lesson 10.6.4 §3's six rows, with at least as many "should not flag"
// cases as "should" (its debugging checklist, item 1).
test("the cases include the lesson's six-row matrix", () => {
  const ids = CASES.map((c) => c.id);

  for (const id of ["none", "transparent", "modal", "decorative", "small", "panel"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.ok(CASES.filter((c) => c.expected === "none").length >= 5);
});

for (const testCase of CASES) {
  test(`case "${testCase.id}": ${testCase.expected === "finding" ? "one finding" : "no finding"}`, () => {
    const findings = scanCase(testCase);

    if (testCase.expected === "none") {
      assert.deepEqual(findings, []);
      return;
    }

    assert.deepEqual(
      findings.map(({ type, severity, count }) => ({ type, severity, count })),
      [{ type: "possible-click-interception", severity: "medium", count: 1 }]
    );
  });
}

test("the findings' reasons describe each case's own element", () => {
  const byId = Object.fromEntries(CASES.map((c) => [c.id, c]));

  assert.deepEqual(scanCase(byId.transparent)[0].reasons, [
    'An element of type "div" has 100% of the visible page\'s area.',
    "Its opacity is 0.02, so it is nearly invisible.",
    'It is set to receive clicks: its pointer-events value is "auto".'
  ]);
  assert.equal(scanCase(byId.varied)[0].reasons[0], 'An element of type "a" has 90% of the visible page\'s area.');
  assert.equal(scanCase(byId["opacity-zero"])[0].reasons[1], "Its opacity is 0, so it can't be seen.");
  assert.equal(scanCase(byId.clobber)[0].reasons[0], 'An element of type "form" has 100% of the visible page\'s area.');
});
