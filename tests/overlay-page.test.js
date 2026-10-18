// Regression test over tests/fixtures/overlay-page.html's cases, which live
// in tests/fixtures/overlay-cases.js so the page and this test read the same
// definitions (decision 0003 §3).
//
// The browser lays a case out from CSS; here each case's lengths are
// resolved against a 1280x720 viewport and handed to the real scanner as
// fake elements, then the real collectFindings() runs. Layout decides the
// hit test, which Node can't compute, so each case's `hitAtButton` stands
// in for document.elementFromPoint() at the button's centre. The page's own
// status line reports the real result in the browser, and the Brave smoke
// test compares the two.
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

// The page's own styling of the case (overlay-page.html): a white box
// with a border around its text, a red fill otherwise, or the case's own
// background; and its ::before content, if any. Colours as a browser
// computes them.
const COMPUTED_COLOURS = { "#fff": "rgb(255, 255, 255)", "#c00": "rgb(204, 0, 0)", transparent: "rgba(0, 0, 0, 0)" };

function overlayElement(spec) {
  const background = spec.background ?? (spec.text ? "#fff" : "#c00");
  const element = {
    __tagName: (spec.tag ?? "div").toUpperCase(),
    __rect: { left: length(spec.left), top: length(spec.top), width: length(spec.width), height: length(spec.height) },
    __style: {
      opacity: spec.opacity,
      pointerEvents: spec.pointerEvents,
      visibility: spec.visibility ?? "visible",
      backgroundColor: COMPUTED_COLOURS[background] ?? background,
      ...(spec.text ? { borderStyle: "solid", borderWidth: "2px" } : {})
    },
    __ownText: spec.text ?? "",
    __pseudo: spec.pseudo ? { "::before": JSON.stringify(spec.pseudo) } : undefined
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
  const overlay = testCase.overlay ? overlayElement(testCase.overlay) : null;
  const elements = overlay ? [button, overlay] : [button];
  const sandbox = loadScannerScripts({
    location: new URL(`${PAGE_URL}?case=${testCase.id}`),
    window: VIEWPORT,
    document: fakeDocument({
      url: `${PAGE_URL}?case=${testCase.id}`,
      elements,
      interactive: [button],
      elementFromPoint: () => (testCase.hitAtButton === "overlay" && overlay ? overlay : button)
    })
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
  assert.ok(CASES.every((c) => ["high", "medium", "none"].includes(c.expected) && ["overlay", "button"].includes(c.hitAtButton)));
});

for (const testCase of CASES) {
  test(`case "${testCase.id}": ${testCase.expected === "none" ? "no finding" : `one ${testCase.expected} finding`}`, () => {
    const findings = scanCase(testCase);

    if (testCase.expected === "none") {
      assert.deepEqual(findings, []);
      return;
    }

    assert.deepEqual(
      findings.map(({ type, severity, count }) => ({ type, severity, count })),
      [{ type: "possible-click-interception", severity: testCase.expected, count: 1 }]
    );
    assert.equal(
      findings[0].reasons.length,
      testCase.expected === "high" ? 4 : 3,
      "a high finding carries the hit-test reason; a medium one doesn't"
    );
  });
}

test("the findings' reasons describe each case's own element", () => {
  const byId = Object.fromEntries(CASES.map((c) => [c.id, c]));

  assert.deepEqual(scanCase(byId.transparent)[0].reasons, [
    'An element (a part of the page) is as large as 100% of the visible page.',
    "It's almost fully see-through (opacity 0.02).",
    'It\'s set to receive clicks.',
    "Clicking the middle of 1 button on this page would hit this layer instead."
  ]);
  assert.equal(scanCase(byId.varied)[0].reasons[0], 'An element (a link) is as large as 90% of the visible page.');
  assert.equal(scanCase(byId["opacity-zero"])[0].reasons[1], "It's fully see-through (opacity 0).");
  assert.equal(scanCase(byId.clobber)[0].reasons[0], 'An element (a part of the page) is as large as 100% of the visible page.');
});
