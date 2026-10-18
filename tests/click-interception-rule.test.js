// Unit tests for extension/detection/click-interception-rule.js.
//
// The single-element rows of Lesson 10.6.4 §3's test matrix, as plain data:
// each negative case removes exactly one of the three signals and must
// remove the finding. The browser versions are on
// tests/fixtures/overlay-page.html.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectClickInterception } from "../extension/detection/click-interception-rule.js";

const CONTEXT = { viewport: { width: 1280, height: 720 } };

function overlay({ tagName = "div", opacity = "0.02", pointerEvents = "auto", width = 1280, height = 720 } = {}) {
  return { tagName, opacity, pointerEvents, rect: { left: 0, top: 0, width, height } };
}

test("a full-viewport, nearly transparent, clickable element is a medium finding", () => {
  const result = detectClickInterception(overlay(), CONTEXT);

  assert.equal(result.type, "possible-click-interception");
  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.equal(result.count, 1);
  assert.deepEqual(result.reasons, [
    "An element (a part of the page) is as large as 100% of the visible page.",
    "It's almost fully see-through (opacity 0.02).",
    'It\'s set to receive clicks.'
  ]);
});

// Lesson 10.6.4 §3: the negative rows matter more than the positive one.
test("removing any one signal removes the finding", () => {
  const cases = {
    "visible full-screen element (opacity 1)": overlay({ opacity: "1" }),
    "decorative transparent element (pointer-events none)": overlay({ opacity: "0.05", pointerEvents: "none" }),
    "small transparent overlay (100x100)": overlay({ width: 100, height: 100 }),
    "visibility: hidden layer (lets clicks through, measured in Brave)": { ...overlay(), visibility: "hidden" }
  };

  for (const [name, candidate] of Object.entries(cases)) {
    assert.equal(detectClickInterception(candidate, CONTEXT), null, name);
  }
});

// Lesson 10.6.4 §8: the pattern, not one set of numbers.
test("the same pattern with other values is still found", () => {
  const varied = detectClickInterception(
    overlay({ tagName: "a", opacity: "0.04", pointerEvents: "all", width: 1216, height: 684 }),
    CONTEXT
  );

  assert.deepEqual(varied.reasons, [
    "An element (a link) is as large as 90% of the visible page.",
    "It's almost fully see-through (opacity 0.04).",
    'It\'s set to receive clicks.'
  ]);
});

test("opacity 0 says it can't be seen, rather than nearly", () => {
  assert.equal(detectClickInterception(overlay({ opacity: "0" }), CONTEXT).reasons[1], "It's fully see-through (opacity 0).");
});

// Decision 0003 §5, pinned until settled: the ratio uses the whole box, so a
// box larger than the window reads above 100%.
test("a box larger than the window is reported with its full area", () => {
  assert.equal(
    detectClickInterception(overlay({ height: 2160 }), CONTEXT).reasons[0],
    "An element (a part of the page) is as large as 300% of the visible page."
  );
});

test("no viewport, or no box, means no finding rather than a guess", () => {
  assert.equal(detectClickInterception(overlay(), {}), null);
  assert.equal(detectClickInterception(overlay(), { viewport: { width: "1280", height: 720 } }), null);
  assert.equal(detectClickInterception({ tagName: "div", opacity: "0", pointerEvents: "auto" }, CONTEXT), null);
  assert.equal(detectClickInterception(undefined, CONTEXT), null);
});

// CLAUDE.md hard boundary #4 and Lesson 10.6.1 §1: layout, never intent.
test("the reasons describe layout, not intent", () => {
  const text = detectClickInterception(overlay(), CONTEXT).reasons.join(" ");

  assert.doesNotMatch(text, /malicious|hijack|steal|attack|trick|scam|fake|safe\b/i);
});

// Step 2 (decision 0003 §2; Lesson 10.6.3 §8): the browser's hit test
// confirming the layer takes a control's click raises it to high.
test("a layer the browser would send a link's or button's click to is high, and says how many", () => {
  const context = {
    ...CONTEXT,
    hitTests: [
      { tagName: "a", coveredBy: [0] },
      { tagName: "a", coveredBy: [2, 0] },
      { tagName: "button", coveredBy: [0] },
      { tagName: "input", coveredBy: [0] },
      { tagName: "a", coveredBy: [] }
    ]
  };
  const result = detectClickInterception(overlay(), context, 0);

  assert.equal(result.severity, "high");
  assert.equal(result.score, 40);
  assert.equal(
    result.reasons.at(-1),
    "Clicking the middle of 2 links, 1 button and 1 form field on this page would hit this layer instead."
  );
});

test("the count reads naturally for one kind of control", () => {
  const one = detectClickInterception(overlay(), { ...CONTEXT, hitTests: [{ tagName: "button", coveredBy: [0] }] }, 0);
  const two = detectClickInterception(
    overlay(),
    { ...CONTEXT, hitTests: [{ tagName: "a", coveredBy: [0] }, { tagName: "select", coveredBy: [0] }] },
    0
  );

  assert.match(one.reasons.at(-1), /^Clicking the middle of 1 button on this page /);
  assert.match(two.reasons.at(-1), /^Clicking the middle of 1 link and 1 form field on this page /);
});

// The underlay and off-screen cases from the 2026-10-10 smoke test: the
// three signals hold, but the browser sends the clicks to the controls.
test("without a confirmed hit, the finding stays medium with three reasons", () => {
  const context = { ...CONTEXT, hitTests: [{ tagName: "button", coveredBy: [] }, { tagName: "a", coveredBy: [7] }] };
  const result = detectClickInterception(overlay(), context, 0);

  assert.equal(result.severity, "medium");
  assert.equal(result.reasons.length, 3);
});

test("a confirmed hit doesn't create a finding the three signals don't support", () => {
  const context = { ...CONTEXT, hitTests: [{ tagName: "button", coveredBy: [0] }] };

  assert.equal(detectClickInterception(overlay({ opacity: "1" }), context, 0), null);
  assert.equal(detectClickInterception({ ...overlay(), visibility: "hidden" }, context, 0), null);
});

test("hit tests naming tags other than links, buttons and form fields don't count", () => {
  const context = { ...CONTEXT, hitTests: [{ tagName: "div", coveredBy: [0] }] };

  assert.equal(detectClickInterception(overlay(), context, 0).severity, "medium");
});

// Decision 0003 §5a: mangafreak's div#dontfoid.
const EMPTY_PAINT = {
  backgroundColor: "rgba(0, 0, 0, 0)",
  hasBackgroundImage: false,
  hasBorder: false,
  hasOutline: false,
  hasBoxShadow: false,
  hasBackdropFilter: false,
  hasPseudoContent: false,
  childElementCount: 0,
  hasText: false
};

test("a layer that draws nothing and takes a control's click is high, and says why it's invisible", () => {
  const layer = { ...overlay({ opacity: "1" }), paint: EMPTY_PAINT };
  const finding = detectClickInterception(layer, { ...CONTEXT, hitTests: [{ tagName: "a", coveredBy: [0] }] }, 0);

  assert.equal(finding.severity, "high");
  assert.deepEqual(finding.reasons, [
    "An element (a part of the page) is as large as 100% of the visible page.",
    "It draws nothing you can see: its background is transparent, and it has no image, border, text or other content.",
    "It's set to receive clicks.",
    "Clicking the middle of 1 link on this page would hit this layer instead."
  ]);
});

test("a layer that draws nothing but takes no control's click isn't reported", () => {
  const layer = { ...overlay({ opacity: "1" }), paint: EMPTY_PAINT };
  assert.equal(detectClickInterception(layer, { ...CONTEXT, hitTests: [{ tagName: "a", coveredBy: [] }] }, 0), null);
  assert.equal(detectClickInterception(layer, { ...CONTEXT, hitTests: [] }, 0), null);
});

test("a visible full-window layer that takes clicks still isn't reported", () => {
  const backdrop = { ...overlay({ opacity: "1" }), paint: { ...EMPTY_PAINT, backgroundColor: "rgba(0, 0, 0, 0.4)" } };
  assert.equal(detectClickInterception(backdrop, { ...CONTEXT, hitTests: [{ tagName: "button", coveredBy: [0] }] }, 0), null);
});
